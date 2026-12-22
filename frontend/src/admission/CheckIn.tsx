import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, CheckCircle, CircleAlert, ScanLine } from 'lucide-react'
import { CatalogResource, ResourceRequestError, type Access } from '../api/CatalogList'
import { showTime } from '../bookings/format'
import Camera from './Camera'
import './admission.css'

type Session = { sessionId: string; startsAt: string }
type EventSessions = { name: string; sessions: Session[] }
type Verdict = { status: 'CHECKED_IN' | 'ALREADY_USED'; seatNumber: string; checkedInAt: string }
const invalid = 'Mã không hợp lệ hoặc vé không thuộc suất này.'
const unknown = 'Chưa xác nhận được lượt vào. Hãy kiểm tra lại vé trước khi cho khách vào.'
const denied = 'Không tìm thấy sự kiện hoặc bạn không có quyền check-in.'
const conflicts: Record<string, string> = {
  INVALID_TICKET: invalid,
  TOO_EARLY: 'Chưa đến giờ check-in. Hãy kiểm tra lại giờ mở cửa.',
  TOO_LATE: 'Đã hết giờ check-in cho suất này.',
}

function Scanner({ access: { token, onUnauthorized }, path }: { access: Access; path: string }) {
  const [camera, setCamera] = useState(false)
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState<Verdict>()
  const request = useRef<AbortController | null>(null)
  const scanButton = useRef<HTMLButtonElement>(null)
  const nextButton = useRef<HTMLButtonElement>(null)
  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => { if (result) nextButton.current?.focus() }, [result])

  const stop = useCallback((message = '') => {
    setCamera(false)
    setError(message)
  }, [])

  const submit = useCallback(async (raw: string) => {
    if (request.current) return
    stop()
    setCode('')
    const normalized = raw.trim().replace(/^([a-f\d]{8})([a-f\d]{4})([a-f\d]{4})([a-f\d]{4})([a-f\d]{12})$/i,
      '$1-$2-$3-$4-$5')
    if (!/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(normalized)) {
      setError(invalid)
      return
    }
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    try {
      const response = await fetch('/api/v1' + path, {
        method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]), cache: 'no-store',
        body: JSON.stringify({ code: normalized }),
      })
      if (controller.signal.aborted) return
      if (response.status === 401) return onUnauthorized()
      if (response.status === 403 || response.status === 404) return setError(denied)
      if (response.status === 400) return setError(invalid)
      const body = await response.json()
      if (controller.signal.aborted) return
      if (response.status === 409) return setError(conflicts[body.code] ?? unknown)
      if (response.status !== 200 || !['CHECKED_IN', 'ALREADY_USED'].includes(body.status) ||
          !body.seatNumber || !Number.isFinite(Date.parse(body.checkedInAt))) return setError(unknown)
      setResult(body)
    } catch {
      if (!controller.signal.aborted) setError(unknown)
    } finally {
      request.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }, [token, onUnauthorized, path, stop])

  if (result) {
    const accepted = result.status === 'CHECKED_IN'
    return <div className="gate-result" data-accepted={accepted}>
      <div role="status">
        {accepted ? <CheckCircle size={44} /> : <CircleAlert size={44} />}
        <h2>{accepted ? 'Được vào cửa' : 'Vé đã sử dụng'}</h2>
        <strong>Ghế {result.seatNumber}</strong>
        <p>Đã vào lúc {showTime.format(new Date(result.checkedInAt))}</p>
        {!accepted && <p>Không cho vào lần nữa bằng vé này.</p>}
      </div>
      <button type="button" ref={nextButton} className="secondary" onClick={() => {
        setResult(undefined)
        requestAnimationFrame(() => scanButton.current?.focus())
      }}>Kiểm vé tiếp theo</button>
    </div>
  }

  return <>
    {error && <p role="alert">{error}</p>}
    {busy && <p role="status">Đang kiểm tra vé…</p>}
    <div className="gate-methods">
      {camera ? <Camera onRead={submit} onStop={stop} /> :
        <button type="button" className="primary" ref={scanButton} disabled={busy}
          onClick={() => { setError(''); setCamera(true) }}><ScanLine />Mở camera quét QR</button>}
      <form onSubmit={e => { e.preventDefault(); void submit(code) }}>
        <label htmlFor="entry-code">Mã vào cửa</label>
        <input id="entry-code" value={code} autoComplete="off" spellCheck={false} autoCapitalize="none"
          maxLength={48} placeholder="Nhập hoặc dán mã trên vé" disabled={busy}
          onChange={e => { setCode(e.target.value); stop() }} />
        <button className="secondary" type="submit" disabled={!code.trim() || busy}>Kiểm tra vé</button>
      </form>
    </div>
  </>
}

const localTime = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
})

function Gate({ event, access, path }: { event: EventSessions; access: Access; path: string }) {
  const [selected, setSelected] = useState('')
  const session = event.sessions.find(s => s.sessionId === selected)
  const start = session && Date.parse(session.startsAt)
  const twoHours = 2 * 60 * 60 * 1000
  return <div className="gate-panel">
    <h2>{event.name}</h2>
    {event.sessions.length === 0 ? <p>Sự kiện chưa có suất diễn.</p> : <>
      <label htmlFor="gate-session">Suất diễn</label>
      <select id="gate-session" value={selected} onChange={e => setSelected(e.target.value)}>
        <option value="">Chọn suất để kiểm vé</option>
        {event.sessions.map(s => <option key={s.sessionId} value={s.sessionId}>{localTime.format(new Date(s.startsAt))}</option>)}
      </select>
      <p className="gate-window">{start === undefined ? 'Check-in từ 2 giờ trước đến 2 giờ sau khi bắt đầu.' :
        'Nhận khách từ ' + localTime.format(start - twoHours) + ' đến ' + localTime.format(start + twoHours) + '.'} Giờ Việt Nam.</p>
      {session && <Scanner key={session.sessionId} access={access} path={path + '/sessions/' + encodeURIComponent(session.sessionId)} />}
    </>}
  </div>
}

export default function CheckIn({ access, eventId, back }: { access: Access; eventId: string; back: string }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [])
  const path = '/check-in/events/' + encodeURIComponent(eventId)
  return <section className="gate">
    <a className="catalog-back" href={back}><ArrowLeft size={18} />Quay lại sự kiện</a>
    <h1 tabIndex={-1} ref={heading}>Check-in</h1>
    <CatalogResource<EventSessions> {...access} path={path} noun="suất diễn"
      renderError={e => e instanceof ResourceRequestError && [403,404].includes(e.status) ? <p role="alert">{denied}</p> : null}>
      {event => <Gate event={event} access={access} path={path} />}
    </CatalogResource>
  </section>
}
