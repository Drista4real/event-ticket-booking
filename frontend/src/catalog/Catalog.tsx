import { useState } from 'react'
import { CatalogList, type Access } from '../api/CatalogList'

import { Seats } from './Seats'
import { Booking } from '../bookings/Booking'

interface Event { eventId: string, name: string }
interface Session { sessionId: string, startsAt: string }

const date = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric'
})
const time = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
})

function Sessions({ event, onHeld, busy, setBusy, ...access }: Access & { event: Event, onHeld: (id: string) => void, busy: boolean, setBusy: (value: boolean) => void }) {
  const [selected, select] = useState<Session | null>(null)
  return <section aria-label="Suất diễn">
    <h2>{event.name}</h2>
    <CatalogList<Session> {...access} path={'/events/' + encodeURIComponent(event.eventId) + '/sessions'}
      noun="suất diễn" empty="Sự kiện này chưa có suất mở bán.">
      {sessions => <><fieldset><legend>Chọn suất diễn · Giờ Việt Nam</legend>
        {sessions.map(session => {
          const startsAt = new Date(session.startsAt)
          return <label key={session.sessionId} className="slot">
            <input type="radio" name="session" checked={selected?.sessionId === session.sessionId}
              disabled={busy} onChange={() => select(session)} />
            <time dateTime={session.startsAt}><strong>{time.format(startsAt)}</strong> {date.format(startsAt)}</time>
          </label>
        })}
      </fieldset>{selected && <Seats key={selected.sessionId} {...access}
        sessionId={selected.sessionId} startsAt={selected.startsAt} busy={busy} setBusy={setBusy} onHeld={onHeld} />}</>}
    </CatalogList>
  </section>
}

export function Catalog({ userId, ...access }: Access & { userId: string }) {
  const [selected, select] = useState<Event | null>(null)
  const [busy, setBusy] = useState(false)
  const storageKey = 'active-booking:' + userId
  const [bookingId, setBookingId] = useState(() => localStorage.getItem(storageKey))
  function openBooking(id: string) {
    localStorage.setItem(storageKey, id)
    setBookingId(id)
  }
  if (bookingId) return <Booking key={bookingId} {...access} bookingId={bookingId} userId={userId} onBack={() => {
    localStorage.removeItem(storageKey)
    setBookingId(null)
  }} />
  return <><h1>Chọn sự kiện</h1>
    <div className="catalog">
      <section aria-label="Danh sách sự kiện">
        <CatalogList<Event> {...access} path="/events" noun="sự kiện" empty="Hiện chưa có sự kiện.">
          {events => <ul className="events">{events.map(event => <li key={event.eventId}>
            <button disabled={busy} aria-pressed={selected?.eventId === event.eventId} onClick={() => select(event)}>
              {event.name}<span aria-hidden="true">↗</span>
            </button>
          </li>)}</ul>}
        </CatalogList>
      </section>
      {selected && <Sessions key={selected.eventId} event={selected} busy={busy} setBusy={setBusy} onHeld={openBooking} {...access} />}
    </div></>
}
