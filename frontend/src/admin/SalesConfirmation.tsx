import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { readResource, ResourceRequestError, type Access } from '../api/CatalogList'
import type { EventDetail } from './adminEvent'

export interface SalesActionProps {
  access: Access
  path: string
  event: EventDetail
  onResolved: (event: EventDetail, notice: string) => void
  onReadDenied: () => void
}

const text = {
  stop: {
    action: 'Ngừng bán',
    title: 'Xác nhận ngừng bán',
    reason: 'Lý do ngừng bán',
    required: 'Nhập lý do ngừng bán.',
    sending: 'Đang ngừng bán…',
    created: 'Đã ngừng bán sự kiện.',
    repeated: 'Sự kiện đã được ngừng bán trước đó.',
    missing: 'Chưa thấy quyết định ngừng bán. Bạn có thể xác nhận lại.',
  },
  reopen: {
    action: 'Mở bán lại',
    title: 'Xác nhận mở bán lại',
    reason: 'Lý do mở bán lại',
    required: 'Nhập lý do mở bán lại.',
    sending: 'Đang mở bán lại…',
    created: 'Đã mở bán lại sự kiện.',
    repeated: 'Sự kiện đã mở bán.',
    missing: 'Chưa thấy quyết định mở bán lại. Bạn có thể xác nhận lại.',
  },
}

const changed = 'Trạng thái bán đã thay đổi. Hãy xem lại trước khi xác nhận.'
const noEligible = 'Phiên xác nhận đã hết hiệu lực vì không còn suất có thể mở bán.'
const checkFailed = 'Chưa kiểm tra được kết quả. Vui lòng kiểm tra lại trước khi gửi.'

type Check = { kind: 'unknown' } | { kind: 'accepted' | 'conflict'; notice: string }
type Props = SalesActionProps & { action: keyof typeof text; children: ReactNode }

export function SalesConfirmation({ access, path, event, onResolved, onReadDenied, action, children }: Props) {
  const copy = text[action]
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const request = useRef<AbortController | null>(null)
  const heading = useId()
  const field = useId()
  const [reason, setReason] = useState('')
  const [invalidReason, setInvalidReason] = useState(false)
  const [pendingCheck, setPendingCheck] = useState<Check | null>(null)
  const [message, setMessage] = useState('')
  const [progress, setProgress] = useState<'sending' | 'checking' | null>(null)
  const feedback = progress === 'checking' ? 'Đang kiểm tra kết quả…' : message

  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => { if (invalidReason && !progress) input.current?.focus() }, [invalidReason, progress])

  function open() {
    if (!pendingCheck) setMessage('')
    dialog.current?.showModal()
    cancel.current?.focus()
  }

  function finish(latest: EventDetail, notice: string) {
    setPendingCheck(null)
    dialog.current?.close()
    onResolved(latest, notice)
  }

  async function checkResult(signal: AbortSignal, check: Check) {
    setProgress('checking')
    setPendingCheck(check)
    try {
      const latest = await readResource<EventDetail>(path, access, signal)
      if (signal.aborted || latest === undefined) return
      if (latest.eventId !== event.eventId || (latest.stop && latest.stop.eventId !== event.eventId)) {
        throw Error('Wrong event')
      }
      if (check.kind === 'conflict') {
        finish(latest, check.notice)
      } else if (latest.revision === event.revision + 1 && Boolean(latest.stop) === (action === 'stop')) {
        finish(latest, check.kind === 'accepted' ? check.notice : copy.created)
      } else if (latest.revision !== event.revision) {
        finish(latest, changed)
      } else if (check.kind === 'accepted') {
        setMessage(checkFailed)
      } else if (action === 'reopen' && !latest.sessions.some(session => session.eligibleIfReopened)) {
        finish(latest, noEligible)
      } else {
        setPendingCheck(null)
        setMessage(copy.missing)
      }
    } catch (error) {
      if (signal.aborted) return
      if (error instanceof ResourceRequestError && (error.status === 403 || error.status === 404)) {
        onReadDenied()
      } else {
        setMessage(checkFailed)
      }
    }
  }

  async function handleResponse(response: Response, signal: AbortSignal) {
    switch (response.status) {
      case 401: return access.onUnauthorized()
      case 403:
      case 404: return onReadDenied()
      case 400: {
        const error = await response.json()
        if (signal.aborted) return
        if (error?.field === 'expectedRevision') {
          await checkResult(signal, { kind: 'conflict', notice: changed })
        } else {
          setInvalidReason(true)
        }
        return
      }
      case 409: {
        const error = await response.json()
        if (signal.aborted) return
        const notice = error?.code === 'NO_ELIGIBLE_SESSION' ? noEligible : changed
        await checkResult(signal, { kind: 'conflict', notice })
        return
      }
      case 200:
      case 201:
        await checkResult(signal, { kind: 'accepted', notice: response.status === 201 ? copy.created : copy.repeated })
        return
      default: await checkResult(signal, { kind: 'unknown' })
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
        await checkResult(signal, pendingCheck ?? { kind: 'unknown' })
        return
      }
      setProgress('sending')
      const response = await fetch('/api/v1' + path + '/' + action + '-sales', {
        method: 'POST', signal, cache: 'no-store',
        headers: { Authorization: 'Bearer ' + access.token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: value, expectedRevision: event.revision }),
      })
      if (!signal.aborted) await handleResponse(response, signal)
    } catch {
      if (!signal.aborted) await checkResult(signal, { kind: 'unknown' })
    } finally {
      if (!signal.aborted) {
        request.current = null
        setProgress(null)
      }
    }
  }

  function submit(form: FormEvent<HTMLFormElement>) {
    form.preventDefault()
    if (request.current || pendingCheck) return
    const value = reason.trim()
    if (!value) {
      setInvalidReason(true)
      input.current?.focus()
      return
    }
    void run(value)
  }

  return <>
    <button type="button" className="secondary admin-sales-action" onClick={open}>{copy.action}</button>
    <dialog ref={dialog} className="admin-sales-dialog" aria-labelledby={heading}
      onCancel={cancelEvent => { if (request.current) cancelEvent.preventDefault() }}
      onClose={() => { setReason(''); setInvalidReason(false) }}>
      <h1 id={heading}>{copy.title}</h1>
      {children}
      <form onSubmit={submit} noValidate>
        <label htmlFor={field}>{copy.reason}</label>
        <textarea ref={input} id={field} rows={3} required disabled={progress !== null} value={reason}
          aria-invalid={invalidReason} aria-describedby={invalidReason ? field + '-error' : undefined}
          onChange={event => { setReason(event.target.value); setInvalidReason(false) }} />
        {invalidReason && <p id={field + '-error'} className="admin-sales-error">{copy.required}</p>}
        <p className="admin-sales-feedback" role="status">
          {progress === 'sending' ? copy.sending : feedback}
        </p>
        <div className="admin-sales-actions">
          <button ref={cancel} type="button" className="secondary" disabled={progress !== null}
            onClick={() => dialog.current?.close()}>Quay lại</button>
          {pendingCheck && progress === null &&
            <button type="button" className="secondary" onClick={() => void run()}>Kiểm tra kết quả</button>}
          <button type="submit" className="primary" disabled={progress !== null || pendingCheck !== null}>{copy.title}</button>
        </div>
      </form>
    </dialog>
  </>
}
