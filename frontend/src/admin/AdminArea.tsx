import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { readResource, ResourceRequestError, type Access } from '../api/CatalogList'
import { showTime } from '../bookings/format'
import { organizerName, sessionTime, type EventDetail, type EventSummary, type SaleStatus } from './adminEvent'
import { adminEventHref, adminHref } from './adminRoutes'
import { AdminCover } from './AdminCover'
import { ReopenSales } from './ReopenSales'
import { StopSales } from './StopSales'
import './admin.css'
import { ArrowUpRight, History, RefreshCw, ScanLine, Search } from 'lucide-react'

const eventsPath = '/admin/events'
const saleLabels = { OPEN: 'Đang mở bán', CLOSED: 'Đã đóng bán', STOPPED: 'Đã ngừng bán' }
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
    update: (apply: (current: T) => T) => setResult(current => {
      if (current?.request !== key || current.token !== token || current.value.status !== 'ready') return current
      return { ...current, value: { status: 'ready', data: apply(current.value.data) } }
    }),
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
        <button type="submit" className="primary"><Search size={19} />Tìm kiếm</button>
      </div>
    </form>}
    <LoadMessage state={state} retry={reload} />
    {events && (events.length === 0 ? <p role="status">Không tìm thấy sự kiện.</p> : <>
      <p className="admin-muted" role="status">{number.format(events.length)} sự kiện</p>
      <ul className="admin-results">
        {events.map(event => <li key={event.eventId}>
          <div>
            <a href={adminEventHref(event.eventId)}>{event.name}<ArrowUpRight size={20} /></a>
            <dl className="admin-result-meta">
              <dt>Mã sự kiện</dt><dd><code>{event.eventId}</code></dd>
              <dt>Người tổ chức</dt><dd>{organizerName(event.organizer)}</dd>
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
  const { state, reload, update } = useAdminRead<EventDetail>(path, access)
  const heading = useRef<HTMLHeadingElement>(null)
  const historyHeading = useRef<HTMLHeadingElement>(null)
  const historyTitle = useId()
  const feedback = useRef<HTMLParagraphElement>(null)
  const [resolution, setResolution] = useState<{ token: string; notice: string; stopped: boolean }>()
  const notice = resolution?.token === access.token ? resolution.notice : ''
  useEffect(() => { heading.current?.focus() }, [])
  useEffect(() => {
    if (notice) (resolution?.stopped ? historyHeading.current : feedback.current)?.focus()
  }, [resolution, notice])
  const event = state.status === 'ready' ? state.data : undefined
  const SalesAction = event?.stop ? ReopenSales : StopSales

  return <section className="admin-area">
    <a className="catalog-back" href={adminHref}>‹ Danh sách sự kiện</a>
    <h1 ref={heading} tabIndex={-1}>{event?.name ?? 'Chi tiết sự kiện'}</h1>
    {event && <dl className="admin-event-meta">
      <dt>Mã sự kiện</dt><dd><code>{event.eventId}</code></dd>
      <dt>Người tổ chức</dt><dd>{organizerName(event.organizer)}</dd>
      <dt>Tình trạng</dt><dd><SaleBadge status={event.saleStatus} /></dd>
    </dl>}
    {event && <a className="secondary admin-entry" href={adminEventHref(eventId) + '/check-in'}><ScanLine size={19} />Check-in</a>}
    {event?.cover && <AdminCover access={access} path={path + '/cover'} name={event.name} cover={event.cover}
      onSaved={cover => update(current => ({ ...current, cover }))} reload={reload} />}
    {state.status !== 'error' && <div className="admin-stats-tools">
      <p className="admin-muted" role="status">
        {event && <>Cập nhật lúc <time dateTime={event.asOf}>{showTime.format(new Date(event.asOf))}</time> · Giờ Việt Nam</>}
      </p>
      <button type="button" className="secondary" aria-disabled={state.status === 'loading'}
        onClick={() => { if (state.status !== 'loading') reload() }}><RefreshCw size={17} />Làm mới</button>
    </div>}
    <LoadMessage state={state} retry={reload} />
    {event && <EventStats sessions={event.sessions} />}
    {notice && <p ref={feedback} role="status" tabIndex={-1}>{notice}</p>}
    {event && <SalesAction key={event.revision} access={access} path={path} event={event} onReadDenied={reload}
      onResolved={(latest, notice) => {
        update(() => latest)
        setResolution({ token: access.token, notice, stopped: !event.stop && Boolean(latest.stop) })
      }} />}
    {event && <section className="admin-history">
      <h2 id={historyTitle} ref={historyHeading} tabIndex={-1}><History />Lịch sử bán vé</h2>
      {event.history.length === 0 ? <p>Chưa có lần ngừng hay mở bán lại.</p> :
        <ol aria-labelledby={historyTitle}>
          {event.history.map(decision => <li key={decision.revision}>
            <p><strong>{decision.kind === 'STOP' ? 'Ngừng bán' : 'Mở bán lại'}</strong></p>
            <dl className="admin-event-meta">
              <dt>Người thực hiện</dt><dd><code>{decision.adminSubject}</code></dd>
              <dt>Thời điểm</dt><dd><time dateTime={decision.decidedAt}>{showTime.format(new Date(decision.decidedAt))}</time></dd>
              <dt>Lý do</dt><dd>{decision.reason}</dd>
            </dl>
          </li>)}
        </ol>}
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
        <th scope="row"><time dateTime={session.startsAt}>{sessionTime.format(new Date(session.startsAt))}</time></th>
        <td><SaleBadge status={session.saleStatus} /></td>
        <td>{number.format(session.available)}</td>
        <td>{number.format(session.held)}</td>
        <td>{number.format(session.sold)}</td>
      </tr>)}</tbody>
    </table>
  </div>
}

export default function AdminArea({ access, eventId }: AdminProps) {
  return eventId ? <EventDetails key={eventId} access={access} eventId={eventId} /> : <EventList access={access} />
}
