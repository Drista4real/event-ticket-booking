import { useEffect, useId, useRef, useState } from 'react'
import type { Access } from '../api/CatalogList'
import { eventHref } from '../bookings/bookingLinks'
import { organizerEventHref, organizerFetch, organizerRequest, OrganizerRequestError, type OrganizerEvent } from './organizerApi'

const messages = {
  name: 'Nhập tên sự kiện.',
  description: 'Nhập mô tả sự kiện.',
  location: 'Nhập địa điểm.',
  slots: 'Thêm ít nhất một suất.',
  startsAt: 'Chọn giờ bắt đầu sau thời điểm hiện tại.',
  seatCount: 'Nhập số ghế lớn hơn 0.',
  priceVnd: 'Nhập giá vé VND lớn hơn 0.'
} as const

export interface PublishIssue {
  field: keyof typeof messages
  slotId?: string
  message: string
}

type Published = Pick<OrganizerEvent, 'id' | 'state'>

function readIssues(value: unknown): PublishIssue[] {
  if (!Array.isArray(value)) return []
  return value.flatMap(item => {
    const field = item?.field
    if (typeof field !== 'string' || !Object.hasOwn(messages, field)) return []
    const recognized = field as PublishIssue['field']
    const slotId = typeof item.slotId === 'string' ? item.slotId : undefined
    return [{ field: recognized, slotId, message: messages[recognized] }]
  })
}

async function publish(path: string, access: Access, signal: AbortSignal) {
  try {
    const response = await organizerFetch(path + '/publish', access.token, signal, { method: 'POST' })
    return await response.json() as Published
  } catch (error) {
    if (signal.aborted) throw error
    if (error instanceof OrganizerRequestError && error.status < 500) throw error
    const latest = await organizerRequest<OrganizerEvent>(path, access.token, signal)
    if (latest.state === 'PUBLISHED') return latest
    throw error
  }
}

export function PublishEvent({ access, event, path, blocked, onBusy, onPublished, onIssues }: Readonly<{
  access: Access
  event: OrganizerEvent
  path: string
  blocked: boolean
  onBusy: (busy: boolean) => void
  onPublished: () => void
  onIssues: (issues: PublishIssue[]) => void
}>) {
  const id = useId()
  const request = useRef<AbortController | null>(null)
  const start = useRef<HTMLButtonElement>(null)
  const confirm = useRef<HTMLButtonElement>(null)
  const feedback = useRef<HTMLParagraphElement>(null)
  const publicLink = useRef<HTMLAnchorElement>(null)
  const previousState = useRef(event.state)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => { if (confirming) confirm.current?.focus() }, [confirming])
  useEffect(() => { if (message) feedback.current?.focus() }, [message])
  useEffect(() => {
    if (previousState.current === 'DRAFT' && event.state === 'PUBLISHED') publicLink.current?.focus()
    previousState.current = event.state
  }, [event.state])

  async function submit() {
    if (blocked || request.current) return
    setMessage('')
    onIssues([])
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    onBusy(true)
    try {
      const result = await publish(path, access, controller.signal)
      if (controller.signal.aborted) return
      if (result.id !== event.id || result.state !== 'PUBLISHED') throw new Error('Unexpected publish result')
      onPublished()
    } catch (error) {
      if (controller.signal.aborted) return
      if (error instanceof OrganizerRequestError && error.status === 401) {
        access.onUnauthorized()
      } else if (error instanceof OrganizerRequestError && error.status === 422) {
        onIssues(readIssues(error.issues))
        setMessage('Kiểm tra thông tin sự kiện và các suất được đánh dấu.')
      } else {
        setMessage('Chưa xác nhận được kết quả xuất bản. Vui lòng thử lại.')
      }
    } finally {
      request.current = null
      if (!controller.signal.aborted) {
        setConfirming(false)
        setBusy(false)
        onBusy(false)
      }
    }
  }

  if (event.state === 'PUBLISHED') {
    return <div className="organizer-publish">
      <p className="organizer-state" data-state="PUBLISHED">Đã xuất bản</p>
      <div className="organizer-actions">
        <a className="route-link" href={eventHref(event.id)} ref={publicLink}>Xem trang sự kiện</a>
        <a className="route-link" href={organizerEventHref(event.id) + '/stats'}>Thống kê ghế</a>
        <a className="route-link" href={organizerEventHref(event.id) + '/check-in'}>Check-in</a>
      </div>
    </div>
  }

  return <div className="organizer-publish">
    <p className="organizer-state">Bản nháp</p>
    {confirming ? <>
      <p id={id}>Tất cả các suất sẽ mở bán. Sau đó, tên, địa điểm, lịch, số ghế và giá vé sẽ được khóa.</p>
      <div className="organizer-actions">
        <button className="primary" type="button" ref={confirm} disabled={blocked || busy}
          aria-describedby={id} onClick={() => void submit()}>
          {busy ? 'Đang xuất bản…' : 'Xác nhận xuất bản'}
        </button>
        <button className="secondary" type="button" disabled={busy}
          onClick={() => { setConfirming(false); requestAnimationFrame(() => start.current?.focus()) }}>Quay lại</button>
      </div>
    </> : <button className="primary" type="button" ref={start}
      aria-describedby={blocked ? id : undefined} disabled={blocked}
      onClick={() => { setMessage(''); setConfirming(true) }}>Xuất bản</button>}
    {blocked && !confirming && <p className="organizer-hint" id={id}>Lưu hoặc hủy các thay đổi đang soạn để xuất bản.</p>}
    {message && <p role="alert" tabIndex={-1} ref={feedback}>{message}</p>}
  </div>
}
