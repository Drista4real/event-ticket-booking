import { useEffect, useRef, useState } from 'react'
import { CatalogList, CatalogResource, ResourceRequestError, type Access } from '../api/CatalogList'
import { money } from '../bookings/format'
import { bookingHref, eventHref, eventsHref, myBookingsHref, type HoldConfirmation, type SetHoldUnresolved, type SignInToHold,
  type UnresolvedHold } from '../bookings/bookingLinks'
import { Seats } from './Seats'

interface EventCard {
  eventId: string
  name: string
  nextStartsAt: string | null
  priceFrom: string | null
  imageUrl: string | null
}
interface Session { sessionId: string, startsAt: string, priceVnd?: string | null }
interface EventDetail extends EventCard {
  sessions: Session[]
  description?: string | null
  location?: string | null
}

const date = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric'
})
const time = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
})

function EventCover({ url }: { url?: string | null }) {
  const [failed, setFailed] = useState(false)
  if (!url || failed) return null
  return <img className="event-cover" src={url} alt="" onError={() => setFailed(true)} />
}

function EventTile({ event }: { event: EventCard }) {
  return <a className="event-card" href={eventHref(event.eventId)}>
    <EventCover key={event.imageUrl} url={event.imageUrl} />
    <div className="event-card-content">
      {event.nextStartsAt && <time dateTime={event.nextStartsAt}>{date.format(new Date(event.nextStartsAt))}</time>}
      <h2>{event.name}</h2>
      {event.priceFrom != null && <p>Từ {money(event.priceFrom, '₫')}</p>}
    </div>
    <span className="event-arrow" aria-hidden="true">→</span>
  </a>
}

export function Catalog() {
  return <section className="catalog-home">
    <h1 tabIndex={-1}>Sự kiện sắp tới</h1>
    <CatalogList<EventCard> path="/catalog/events" noun="sự kiện" empty="Chưa có sự kiện sắp tới.">
      {events => <ul className="event-grid">{events.map(event => <li key={event.eventId}><EventTile event={event} /></li>)}</ul>}
    </CatalogList>
  </section>
}

interface EventFlow {
  demo: boolean
  access?: Access
  onHeld: (id: string) => void
  onSignIn: SignInToHold
  resume?: HoldConfirmation
  onResumeHandled?: () => void
  sessionId?: string
  unresolvedHolds: UnresolvedHold[]
  setHoldUnresolved: SetHoldUnresolved
}

function Show({ event, demo, access, onHeld, onSignIn, resume, onResumeHandled, onStopped, sessionId,
  unresolvedHolds, setHoldUnresolved }: EventFlow & { event: EventDetail; onStopped: (bookingId?: string) => void }) {
  const requestedSession = resume?.sessionId ?? sessionId
  const [selected, select] = useState(() => event.sessions.find(session => session.sessionId === requestedSession))
  const [closedSelection, setClosedSelection] = useState(Boolean(requestedSession && !selected))
  const [busy, setBusy] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [event.eventId])
  useEffect(() => {
    if (closedSelection && resume) onResumeHandled?.()
  }, [closedSelection, resume, onResumeHandled])
  const prefix = demo ? '/demo/catalog' : '/catalog'

  return <section className="event-detail">
    <h1 ref={heading} tabIndex={-1}>{event.name}</h1>
    <EventCover key={event.imageUrl} url={event.imageUrl} />
    {event.location && <p className="event-location"><strong>Địa điểm</strong> {event.location}</p>}
    {event.description && <p className="event-description">{event.description}</p>}
    {closedSelection && <p role="alert">Suất đã chọn không còn mở bán.</p>}
    {event.sessions.length === 0 ? <p role="status">Sự kiện này chưa có suất mở bán.</p> :
      <fieldset>
        <legend>Chọn giờ tham dự <span className="field-hint">Giờ Việt Nam</span></legend>
        <div className="session-grid">{event.sessions.map(session => {
          const startsAt = new Date(session.startsAt)
          return <label key={session.sessionId} className="slot">
            <input type="radio" name="session" checked={selected?.sessionId === session.sessionId}
              disabled={busy} onChange={() => {
                onResumeHandled?.()
                setClosedSelection(false)
                select(session)
              }} />
            <span className="slot-detail">
              <time dateTime={session.startsAt}><strong>{time.format(startsAt)}</strong> {date.format(startsAt)}</time>
              {session.priceVnd != null && <span>{money(session.priceVnd, '₫')}</span>}
            </span>
          </label>
        })}</div>
      </fieldset>}
    {selected && <Seats key={selected.sessionId} access={access} demo={demo} eventName={event.name}
      inventoryPath={prefix + '/sessions/' + encodeURIComponent(selected.sessionId) + '/seats'}
      sessionId={selected.sessionId} startsAt={selected.startsAt} busy={busy} setBusy={setBusy}
      onHeld={onHeld} onSignIn={onSignIn} onStopped={onStopped}
      resume={resume?.sessionId === selected.sessionId ? resume : undefined}
      onResumeHandled={onResumeHandled} setHoldUnresolved={setHoldUnresolved}
      unresolvedHolds={unresolvedHolds.filter(hold => hold.sessionId === selected.sessionId)} />}
  </section>
}

function StoppedEvent({ bookingId, canReadOrders, clearResume }: {
  bookingId?: string; canReadOrders: boolean; clearResume?: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [])
  useEffect(() => { clearResume?.() }, [clearResume])
  return <section className="event-detail">
    <h1 ref={heading} tabIndex={-1}>Sự kiện đã ngừng bán</h1>
    {bookingId ? <a href={bookingHref(bookingId)}>Mở đơn hiện có</a> :
      canReadOrders && <a href={myBookingsHref}>Kiểm tra đơn</a>}
  </section>
}

export function EventDetails({ eventId, ...flow }: EventFlow & { eventId: string }) {
  const prefix = flow.demo ? '/demo/catalog' : '/catalog'
  const [stopped, setStopped] = useState<{ bookingId?: string }>()
  function stoppedView(bookingId?: string) {
    return <StoppedEvent bookingId={bookingId} canReadOrders={Boolean(flow.access)}
      clearResume={flow.resume ? flow.onResumeHandled : undefined} />
  }
  return <>
    <a className="catalog-back" href={eventsHref}>‹ Trang chủ</a>
    {stopped ? stoppedView(stopped.bookingId) :
      <CatalogResource<EventDetail> {...(flow.demo ? flow.access : undefined)}
        path={prefix + '/events/' + encodeURIComponent(eventId)} noun="sự kiện"
        renderError={error => error instanceof ResourceRequestError && error.status === 410 ? stoppedView() : undefined}>
        {event => <Show event={event} {...flow} onStopped={bookingId => setStopped({ bookingId })} />}
      </CatalogResource>}
  </>
}
