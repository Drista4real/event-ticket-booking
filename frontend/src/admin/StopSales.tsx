import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { readResource, ResourceRequestError, type Access } from '../api/CatalogList'

export interface StopDecision {
  eventId: string
  adminSubject: string
  stoppedAt: string
  reason: string
}

interface Props {
  access: Access
  path: string
  eventId: string
  name: string
  sessionCount: number
  onStopped: (decision: StopDecision, notice: string) => void
  onReadDenied: () => void
}

export function StopSales({ access, path, eventId, name, sessionCount, onStopped, onReadDenied }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const request = useRef<AbortController | null>(null)
  const heading = useId()
  const field = useId()
  const [reason, setReason] = useState('')
  const [invalidReason, setInvalidReason] = useState(false)
  const [needsCheck, setNeedsCheck] = useState(false)
  const [message, setMessage] = useState('')
  const [progress, setProgress] = useState<'sending' | 'checking' | null>(null)

  useEffect(() => () => request.current?.abort(), [])

  function open() {
    if (!needsCheck) setMessage('')
    dialog.current?.showModal()
    cancel.current?.focus()
  }

  function finish(decision: StopDecision, notice: string) {
    dialog.current?.close()
    onStopped(decision, notice)
  }

  async function checkResult(signal: AbortSignal) {
    setProgress('checking')
    setNeedsCheck(true)
    try {
      const event = await readResource<{ eventId: string; stop: StopDecision | null }>(path, access, signal)
      if (signal.aborted || event === undefined) return
      if (event.eventId !== eventId || (event.stop && event.stop.eventId !== eventId)) throw Error('Wrong event')
      if (event.stop) {
        finish(event.stop, 'Đã ngừng bán sự kiện.')
      } else {
        setNeedsCheck(false)
        setMessage('Chưa thấy quyết định ngừng bán. Bạn có thể xác nhận lại.')
      }
    } catch (error) {
      if (signal.aborted) return
      if (error instanceof ResourceRequestError && (error.status === 403 || error.status === 404)) {
        onReadDenied()
      } else {
        setMessage('Chưa kiểm tra được kết quả. Vui lòng kiểm tra lại trước khi gửi.')
      }
    }
  }

  async function run(value?: string) {
    if (request.current) return
    const active = new AbortController()
    request.current = active
    const { signal } = active
    setMessage('')
    try {
      if (value === undefined) {
        await checkResult(signal)
        return
      }
      setProgress('sending')
      const response = await fetch('/api/v1' + path + '/stop-sales', {
        method: 'POST', signal, cache: 'no-store',
        headers: { Authorization: 'Bearer ' + access.token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: value }),
      })
      if (signal.aborted) return
      switch (response.status) {
        case 401: return access.onUnauthorized()
        case 403:
        case 404: return onReadDenied()
        case 400: return setInvalidReason(true)
        case 200:
        case 201: {
          const decision: StopDecision = await response.json()
          if (signal.aborted) return
          if (decision?.eventId !== eventId) throw Error('Wrong event')
          finish(decision, response.status === 201 ? 'Đã ngừng bán sự kiện.' : 'Sự kiện đã được ngừng bán trước đó.')
          return
        }
        default: await checkResult(signal)
      }
    } catch {
      if (!signal.aborted) await checkResult(signal)
    } finally {
      if (!signal.aborted) {
        request.current = null
        setProgress(null)
      }
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (request.current || needsCheck) return
    const value = reason.trim()
    if (!value) {
      setInvalidReason(true)
      return
    }
    void run(value)
  }

  return <>
    <button type="button" className="secondary admin-stop-action" onClick={open}>Ngừng bán</button>
    <dialog ref={dialog} className="admin-stop-dialog" aria-labelledby={heading}
      onCancel={event => { if (request.current) event.preventDefault() }}
      onClose={() => { setReason(''); setInvalidReason(false) }}>
      <h1 id={heading}>Xác nhận ngừng bán</h1>
      <dl className="admin-event-meta">
        <dt>Sự kiện</dt><dd>{name}</dd>
        <dt>Mã sự kiện</dt><dd><code>{eventId}</code></dd>
      </dl>
      <p>{sessionCount} suất sẽ ngừng nhận lượt giữ ghế mới.</p>
      <form onSubmit={submit} noValidate>
        <label htmlFor={field}>Lý do ngừng bán</label>
        <textarea id={field} rows={3} required disabled={progress !== null} value={reason}
          aria-invalid={invalidReason || undefined} aria-describedby={invalidReason ? field + '-error' : undefined}
          onChange={event => { setReason(event.target.value); setInvalidReason(false) }} />
        {invalidReason && <p id={field + '-error'} role="alert">Nhập lý do ngừng bán.</p>}
        {message && <p role="status">{message}</p>}
        {progress && <p role="status">{progress === 'checking' ? 'Đang kiểm tra kết quả…' : 'Đang ngừng bán…'}</p>}
        <div className="admin-stop-actions">
          <button ref={cancel} type="button" className="secondary" disabled={progress !== null}
            onClick={() => dialog.current?.close()}>Quay lại</button>
          {needsCheck && progress === null &&
            <button type="button" className="secondary" onClick={() => void run()}>Kiểm tra kết quả</button>}
          <button type="submit" className="primary" disabled={progress !== null || needsCheck}>Xác nhận ngừng bán</button>
        </div>
      </form>
    </dialog>
  </>
}
