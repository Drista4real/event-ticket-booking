import { useEffect, useRef, useState } from 'react'
import { CatalogList, CatalogResource, type Access } from '../api/CatalogList'
import { money } from '../bookings/format'
import { eventHref, eventsHref } from '../bookings/bookingLinks'
import { Seats } from './Seats'

interface EventCard {
  eventId: string
  name: string
  nextStartsAt: string | null
  priceFrom: string | null
  imageUrl: string | null
}
interface Session { sessionId: string, startsAt: string }
interface EventDetail extends EventCard { sessions: Session[] }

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
  onSignIn: () => void
}

function Show({ event, demo, access, onHeld, onSignIn }: EventFlow & { event: EventDetail }) {
  const [selected, select] = useState<Session | null>(null)
  const [busy, setBusy] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [event.eventId])
  const prefix = demo ? '/demo/catalog' : '/catalog'

  return <section className="event-detail">
    <h1 ref={heading} tabIndex={-1}>{event.name}</h1>
    <EventCover key={event.imageUrl} url={event.imageUrl} />
    {event.sessions.length === 0 ? <p role="status">Sự kiện này chưa có suất mở bán.</p> :
      <fieldset>
        <legend>Chọn giờ tham dự <span className="field-hint">Giờ Việt Nam</span></legend>
        <div className="session-grid">{event.sessions.map(session => {
          const startsAt = new Date(session.startsAt)
          return <label key={session.sessionId} className="slot">
            <input type="radio" name="session" checked={selected?.sessionId === session.sessionId}
              disabled={busy} onChange={() => select(session)} />
            <time dateTime={session.startsAt}><strong>{time.format(startsAt)}</strong> {date.format(startsAt)}</time>
          </label>
        })}</div>
      </fieldset>}
    {selected && <Seats key={selected.sessionId} access={access} demo={demo}
      inventoryPath={prefix + '/sessions/' + encodeURIComponent(selected.sessionId) + '/seats'}
      sessionId={selected.sessionId} startsAt={selected.startsAt} busy={busy} setBusy={setBusy}
      onHeld={onHeld} onSignIn={onSignIn} />}
  </section>
}

export function EventDetails({ eventId, ...flow }: EventFlow & { eventId: string }) {
  const prefix = flow.demo ? '/demo/catalog' : '/catalog'
  return <>
    <a className="catalog-back" href={eventsHref}>‹ Trang chủ</a>
    <CatalogResource<EventDetail> {...(flow.demo ? flow.access : undefined)}
      path={prefix + '/events/' + encodeURIComponent(eventId)} noun="sự kiện">
      {event => <Show event={event} {...flow} />}
    </CatalogResource>
  </>
}
