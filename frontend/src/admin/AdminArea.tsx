import { useEffect, useRef, useState, type FormEvent } from 'react'
import { readResource, ResourceRequestError, type Access } from '../api/CatalogList'
import { showTime } from '../bookings/format'
import { adminEventHref, adminHref } from './adminRoutes'
import { StopSales, type StopDecision } from './StopSales'
import './admin.css'

const eventsPath = '/admin/events'
const saleLabels = { OPEN: 'Đang mở bán', CLOSED: 'Đã đóng bán', STOPPED: 'Đã ngừng bán' }
type SaleStatus = keyof typeof saleLabels
type Organizer = { subject: string; displayName: string | null }

interface EventSummary {
  eventId: string
  name: string
  organizer: Organizer | null
  saleStatus: SaleStatus
}

interface EventDetail extends EventSummary {
  asOf: string
  sessions: { sessionId: string; startsAt: string; available: number; held: number; sold: number;
    saleStatus: 'OPEN' | 'CLOSED' }[]
  stop: StopDecision | null
}

const date = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
const number = new Intl.NumberFormat('vi-VN')

type Load<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error'; code?: number }
type AdminProps = { access: Access; eventId?: string }

function useAdminRead<T>(path: string, { token, onUnauthorized }: Access) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ request: string; token: string; value: Load<T> }>()
  const key = path + '|' + attempt
  useEffect(() => {
    const request = new AbortController()
    const signal = request.signal
    function finish(value: Load<T>) {
      if (!signal.aborted) setResult({ request: key, token, value })
    }
    void readResource<T>(path, { token, onUnauthorized }, signal)
      .then(data => { if (data !== undefined) finish({ status: 'ready', data }) })
      .catch(error => finish({ status: 'error', code: error instanceof ResourceRequestError ? error.status : undefined }))
    return () => request.abort()
  }, [key, path, token, onUnauthorized])

  const state: Load<T> = result?.request === key && result.token === token ? result.value : { status: 'loading' }
  return {
    state,
    reload: () => setAttempt(value => value + 1),
    replace: (data: T) => setResult({ request: key, token, value: { status: 'ready', data } }),
  }
}

function LoadMessage({ state, retry }: { state: Load<unknown>; retry: () => void }) {
  if (state.status === 'loading') return <p role="status">Đang tải dữ liệu quản trị…</p>
  if (state.status !== 'error') return null
  if (state.code === 403) return <p role="alert">Tài khoản này chưa có quyền quản trị sự kiện.</p>
  if (state.code === 404) return <p role="alert">Không tìm thấy sự kiện này.</p>
  return <div>
    <p role="alert">Không tải được dữ liệu quản trị.</p>
    <button type="button" className="secondary" onClick={retry}>Thử lại</button>
  </div>
}

function OrganizerName({ organizer }: { organizer: Organizer | null }) {
  return organizer?.displayName ?? organizer?.subject ?? 'Chưa có thông tin người tổ chức'
}

function SaleBadge({ status }: { status: SaleStatus }) {
  return <span className="admin-sale-status" data-status={status}>{saleLabels[status]}</span>
}

function EventList({ access }: AdminProps) {
  const [query, setQuery] = useState('')
  const path = query ? eventsPath + '?' + new URLSearchParams({ q: query }) : eventsPath
  const { state, reload } = useAdminRead<EventSummary[]>(path, access)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [])

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const term = String(new FormData(event.currentTarget).get('q') ?? '').trim()
    if (term === query) reload()
    else setQuery(term)
  }

  const events = state.status === 'ready' ? state.data : undefined
  const blocked = state.status === 'error' && state.code === 403
  return <section className="admin-area">
    <h1 ref={heading} tabIndex={-1}>Quản trị sự kiện</h1>
    {!blocked && <form role="search" className="admin-search" onSubmit={search}>
      <label htmlFor="admin-query">Tên hoặc mã sự kiện</label>
      <div>
        <input type="search" id="admin-query" name="q" autoComplete="off" />
        <button type="submit" className="primary">Tìm kiếm</button>
      </div>
    </form>}
    <LoadMessage state={state} retry={reload} />
    {events && (events.length === 0 ? <p role="status">Không tìm thấy sự kiện.</p> : <>
      <p className="admin-muted" role="status">{number.format(events.length)} sự kiện</p>
      <ul className="admin-results">
        {events.map(event => <li key={event.eventId}>
          <div>
            <a href={adminEventHref(event.eventId)}>{event.name}</a>
            <dl className="admin-result-meta">
              <dt>Mã sự kiện</dt><dd><code>{event.eventId}</code></dd>
              <dt>Người tổ chức</dt><dd><OrganizerName organizer={event.organizer} /></dd>
            </dl>
          </div>
          <SaleBadge status={event.saleStatus} />
        </li>)}
      </ul>
    </>)}
  </section>
}

function EventDetails({ access, eventId }: { access: Access; eventId: string }) {
  const path = eventsPath + '/' + encodeURIComponent(eventId)
  const { state, reload, replace } = useAdminRead<EventDetail>(path, access)
  const heading = useRef<HTMLHeadingElement>(null)
  const historyHeading = useRef<HTMLHeadingElement>(null)
  const [stopNotice, setStopNotice] = useState('')
  useEffect(() => { heading.current?.focus() }, [])
  useEffect(() => { if (stopNotice) historyHeading.current?.focus() }, [stopNotice])
  const event = state.status === 'ready' ? state.data : undefined

  return <section className="admin-area">
    <a className="catalog-back" href={adminHref}>‹ Danh sách sự kiện</a>
    <h1 ref={heading} tabIndex={-1}>{event?.name ?? 'Chi tiết sự kiện'}</h1>
    {event && <dl className="admin-event-meta">
      <dt>Mã sự kiện</dt><dd><code>{event.eventId}</code></dd>
      <dt>Người tổ chức</dt><dd><OrganizerName organizer={event.organizer} /></dd>
      <dt>Tình trạng</dt><dd><SaleBadge status={event.saleStatus} /></dd>
    </dl>}
    {state.status !== 'error' && <div className="admin-stats-tools">
      <p className="admin-muted" role="status">
        {event && <>Cập nhật lúc <time dateTime={event.asOf}>{showTime.format(new Date(event.asOf))}</time> · Giờ Việt Nam</>}
      </p>
      <button type="button" className="secondary" aria-disabled={state.status === 'loading'}
        onClick={() => { if (state.status !== 'loading') reload() }}>Làm mới</button>
    </div>}
    <LoadMessage state={state} retry={reload} />
    {event && <EventStats sessions={event.sessions} />}
    {event && !event.stop && <StopSales access={access} path={path} eventId={eventId}
      name={event.name} sessionCount={event.sessions.length} onReadDenied={reload}
      onStopped={(stop, notice) => {
        replace({ ...event, stop, saleStatus: 'STOPPED',
          sessions: event.sessions.map(session => ({ ...session, saleStatus: 'CLOSED' })) })
        setStopNotice(notice)
      }} />}
    {event?.stop && <section className="admin-history">
      {stopNotice && <p role="status">{stopNotice}</p>}
      <h2 ref={historyHeading} tabIndex={-1}>Lịch sử ngừng bán</h2>
      <dl className="admin-event-meta">
        <dt>Người thực hiện</dt><dd><code>{event.stop.adminSubject}</code></dd>
        <dt>Thời điểm</dt><dd><time dateTime={event.stop.stoppedAt}>{showTime.format(new Date(event.stop.stoppedAt))}</time></dd>
        <dt>Lý do</dt><dd>{event.stop.reason}</dd>
      </dl>
    </section>}
  </section>
}

function EventStats({ sessions }: Pick<EventDetail, 'sessions'>) {
  if (!sessions.length) return <p>Sự kiện này chưa có suất.</p>
  return <div className="admin-table-scroll" tabIndex={0} role="region" aria-labelledby="admin-table-caption">
    <table>
      <caption id="admin-table-caption">Số ghế theo suất</caption>
      <thead><tr>
        <th scope="col">Suất</th>
        <th scope="col">Tình trạng</th>
        <th scope="col">Còn trống</th>
        <th scope="col">Đang giữ</th>
        <th scope="col">Đã bán</th>
      </tr></thead>
      <tbody>{sessions.map(session => <tr key={session.sessionId}>
        <th scope="row"><time dateTime={session.startsAt}>{date.format(new Date(session.startsAt))}</time></th>
        <td><SaleBadge status={session.saleStatus} /></td>
        <td>{number.format(session.available)}</td>
        <td>{number.format(session.held)}</td>
        <td>{number.format(session.sold)}</td>
      </tr>)}</tbody>
    </table>
  </div>
}

export default function AdminArea({ access, eventId }: AdminProps) {
  return eventId ? <EventDetails access={access} eventId={eventId} /> : <EventList access={access} />
}
