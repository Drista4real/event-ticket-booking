import { useEffect, useRef, useState } from 'react'
import type { Access } from '../api/CatalogList'
import { showTime } from '../bookings/format'
import { RefreshCw } from 'lucide-react'
import './organizer.css'
import { organizerEventHref, organizerEventsPath, organizerRequest, OrganizerRequestError } from './organizerApi'

interface Snapshot {
  asOf: string
  sessions: { sessionId: string, startsAt: string, available: number, held: number, sold: number }[]
}

type LoadResult = { status: 'loading' } | { status: 'ready', snapshot: Snapshot }
  | { status: 'error', message: string, retry: boolean }

const accessMessages: Record<number, string> = {
  403: 'Tài khoản này chưa có quyền tổ chức sự kiện.',
  404: 'Không tìm thấy sự kiện này.',
  409: 'Bạn có thể xem thống kê sau khi xuất bản sự kiện.',
}
const count = new Intl.NumberFormat('vi-VN')

export default function SeatStats({ access, eventId }: Readonly<{ access: Access, eventId: string }>) {
  const { token, onUnauthorized } = access
  const heading = useRef<HTMLHeadingElement>(null)
  const [reload, setReload] = useState(0)
  const [result, setResult] = useState<LoadResult>({ status: 'loading' })

  useEffect(() => { heading.current?.focus() }, [])
  useEffect(() => {
    const request = new AbortController()
    const { signal } = request
    const path = organizerEventsPath + '/' + encodeURIComponent(eventId) + '/stats'
    setResult({ status: 'loading' })
    async function load() {
      try {
        const snapshot = await organizerRequest<Snapshot>(path, token, signal)
        if (!signal.aborted) setResult({ status: 'ready', snapshot })
      } catch (error) {
        if (signal.aborted) return
        const code = error instanceof OrganizerRequestError ? error.status : 0
        if (code === 401) {
          onUnauthorized()
          return
        }
        const message = accessMessages[code]
        setResult({ status: 'error', message: message ?? 'Không thể tải thống kê ghế.', retry: message === undefined })
      }
    }

    void load()
    return () => request.abort()
  }, [eventId, onUnauthorized, reload, token])

  const loading = result.status === 'loading'
  const snapshot = result.status === 'ready' ? result.snapshot : undefined
  return <section className="organizer seat-stats">
    <a className="catalog-back" href={organizerEventHref(eventId)}>Quay lại sự kiện</a>
    <h1 ref={heading} tabIndex={-1}>Thống kê ghế</h1>
    <div className="organizer-panel">
      <div className="organizer-section-heading seat-stats-actions">
        <p role="status">{loading ? 'Đang tải thống kê…' : snapshot &&
          <>Đọc lúc <time dateTime={snapshot.asOf}>{showTime.format(new Date(snapshot.asOf))}</time> · Giờ Việt Nam</>}</p>
        {(result.status !== 'error' || result.retry) && <button className="secondary" type="button"
          aria-disabled={loading} onClick={() => {
            if (loading) return
            setResult({ status: 'loading' })
            setReload(value => value + 1)
          }}><RefreshCw size={17} />{result.status === 'error' ? 'Thử lại' : 'Làm mới'}</button>}
      </div>
      {result.status === 'error' && <p role="alert">{result.message}</p>}
      {snapshot && <table>
        <caption>Số ghế theo suất</caption>
        <thead><tr>
          <th scope="col">Suất</th>
          <th scope="col">Còn trống</th>
          <th scope="col">Đang giữ</th>
          <th scope="col">Đã bán</th>
        </tr></thead>
        <tbody>{snapshot.sessions.map(session => <tr key={session.sessionId}>
          <th scope="row"><time dateTime={session.startsAt}>{showTime.format(new Date(session.startsAt))}</time></th>
          <td>{count.format(session.available)}</td>
          <td>{count.format(session.held)}</td>
          <td>{count.format(session.sold)}</td>
        </tr>)}</tbody>
      </table>}
    </div>
  </section>
}
