import { useState } from 'react'
import { CatalogList, type Access } from '../api/CatalogList'

interface Event { eventId: string, name: string }
interface Session { sessionId: string, startsAt: string }

const date = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric'
})
const time = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
})

function Sessions({ event, ...access }: Access & { event: Event }) {
  const [selectedId, select] = useState<string | null>(null)
  return <section aria-label="Suất diễn">
    <h2>{event.name}</h2>
    <CatalogList<Session> {...access} path={'/events/' + encodeURIComponent(event.eventId) + '/sessions'}
      noun="suất diễn" empty="Sự kiện này chưa có suất mở bán.">
      {sessions => <fieldset><legend>Chọn suất diễn · Giờ Việt Nam</legend>
        {sessions.map(session => {
          const startsAt = new Date(session.startsAt)
          return <label key={session.sessionId} className="slot">
            <input type="radio" name="session" checked={selectedId === session.sessionId}
              onChange={() => select(session.sessionId)} />
            <time dateTime={session.startsAt}><strong>{time.format(startsAt)}</strong> {date.format(startsAt)}</time>
          </label>
        })}
      </fieldset>}
    </CatalogList>
  </section>
}

export function Catalog(access: Access) {
  const [selected, select] = useState<Event | null>(null)
  return <><h1>Chọn sự kiện</h1>
    <div className="catalog">
      <section aria-label="Danh sách sự kiện">
        <CatalogList<Event> {...access} path="/events" noun="sự kiện" empty="Hiện chưa có sự kiện.">
          {events => <ul className="events">{events.map(event => <li key={event.eventId}>
            <button aria-pressed={selected?.eventId === event.eventId} onClick={() => select(event)}>
              {event.name}<span aria-hidden="true">↗</span>
            </button>
          </li>)}</ul>}
        </CatalogList>
      </section>
      {selected && <Sessions key={selected.eventId} event={selected} {...access} />}
    </div></>
}
