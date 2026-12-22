import { useEffect, useRef, useState } from 'react'
import { Armchair, CalendarDays, Heart, MapPin } from 'lucide-react'
import { CatalogResource, ResourceRequestError } from '../api/CatalogList'
import type { CustomerAccess } from '../bookings/BookingArea'
import { money } from '../bookings/format'
import { bookingHref, eventsHref, myBookingsHref, type HoldConfirmation, type SetHoldUnresolved, type SignInToHold,
  type UnresolvedHold } from '../bookings/bookingLinks'
import { Cover, date, posterTitle, time, type EventCard } from './EventArt'
import { categoryLabels, eventPlace } from './eventMetadata'
import { Seats } from './Seats'
import { useSavedEvents } from './useSavedEvents'
import './event-detail.css'

interface Session { sessionId: string, startsAt: string, priceVnd?: string | null }
interface EventDetail extends EventCard {
  sessions: Session[]
  description?: string | null
}

interface EventFlow {
  demo: boolean
  access?: CustomerAccess
  onHeld: (id: string) => void
  onSignIn: SignInToHold
  resume?: HoldConfirmation
  onResumeHandled?: () => void
  sessionId?: string
  unresolvedHolds: UnresolvedHold[]
  setHoldUnresolved: SetHoldUnresolved
}

const weekday = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', weekday: 'long' })

function SaveEvent({ id, account }: { id: string; account?: string }) {
  const { saved, toggle } = useSavedEvents(account)
  const active = saved.includes(id)
  return <button type="button" className="detail-save" onClick={() => toggle(id)}
    aria-label="Lưu sự kiện" aria-pressed={active}>
    <Heart size={18} fill={active ? 'currentColor' : 'none'} aria-hidden="true" />
    {active ? 'Đã lưu' : 'Lưu sự kiện'}
  </button>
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

  const title = posterTitle(event.name)
  const place = eventPlace(event, true)
  const edition = event.name.slice(title.length).replace(/^ · /, '')
  const firstDate = selected?.startsAt ?? event.nextStartsAt ?? event.sessions[0]?.startsAt
  const day = firstDate ? new Date(firstDate) : undefined

  return <section className="event-detail">
    <div className="detail-intro">
      <Cover event={event} banner />
      <div className="detail-copy">
        {(edition || event.category) && <span className="event-edition">
          {[event.category && categoryLabels[event.category], edition].filter(Boolean).join(' · ')}
        </span>}
        <h1 ref={heading} tabIndex={-1} aria-label={event.name}>{title}</h1>
        {day && <p className="event-location"><CalendarDays size={19} />
          <time dateTime={firstDate}>{weekday.format(day)}, {date.format(day)}</time>
          {event.sessions.length > 0 && <span>· {event.sessions.length} suất</span>}
        </p>}
        {place && <p className="event-location"><MapPin size={19} /><span>{place}</span></p>}
        {(event.priceFrom != null || !demo) && <div className="detail-footer">
          {event.priceFrom != null && <strong>Từ {money(event.priceFrom, 'đ')}</strong>}
          {!demo && <SaveEvent key={access?.userId} id={event.eventId} account={access?.userId} />}
        </div>}
      </div>
    </div>
    {event.description && <p className="event-description">{event.description}</p>}
    {closedSelection && <p role="alert">Suất đã chọn không còn mở bán.</p>}
    {event.sessions.length === 0 ? <p role="status">Sự kiện này chưa có suất mở bán.</p> :
      <div className="selection">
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
        </fieldset>
        {selected ? <Seats key={selected.sessionId} access={access} demo={demo} eventName={event.name}
          inventoryPath={prefix + '/sessions/' + encodeURIComponent(selected.sessionId) + '/seats'}
          sessionId={selected.sessionId} startsAt={selected.startsAt} busy={busy} setBusy={setBusy}
          onHeld={onHeld} onSignIn={onSignIn} onStopped={onStopped}
          resume={resume?.sessionId === selected.sessionId ? resume : undefined}
          onResumeHandled={onResumeHandled} setHoldUnresolved={setHoldUnresolved}
          unresolvedHolds={unresolvedHolds.filter(hold => hold.sessionId === selected.sessionId)} /> :
          <section className="seats">
            <h2>Chọn ghế</h2>
            <div className="seat-prompt">
              <div aria-hidden="true"><Armchair /><Armchair /><Armchair /></div>
              <p>Chọn giờ tham dự để xem ghế còn trống và giá vé.</p>
            </div>
          </section>}
      </div>}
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
  return <div className="event-page">
    <a className="catalog-back" href={eventsHref}>‹ Trang chủ</a>
    {stopped ? stoppedView(stopped.bookingId) :
      <CatalogResource<EventDetail> {...(flow.demo ? flow.access : undefined)}
        path={prefix + '/events/' + encodeURIComponent(eventId)} noun="sự kiện"
        renderError={error => error instanceof ResourceRequestError && error.status === 410 ? stoppedView() : undefined}>
        {event => <Show event={event} {...flow} onStopped={bookingId => setStopped({ bookingId })} />}
      </CatalogResource>}
  </div>
}
