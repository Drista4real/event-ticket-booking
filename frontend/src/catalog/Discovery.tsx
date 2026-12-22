import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, Brush, CalendarDays, ChevronDown, Clock3,
  LayoutGrid, List, Mic, Music, Search, Ticket, X } from 'lucide-react'
import { CatalogResource, readList, readResource } from '../api/CatalogList'
import { eventHref } from '../bookings/bookingLinks'
import sunTitle from '../assets/sun-title.webp'
import { money } from '../bookings/format'
import { artwork, category, Cover, date, posterTitle, searchable, time, type EventCard } from './EventArt'
import './discovery.css'

export interface Discovery { query: string; calendar: boolean }
const initial: Discovery = { query: '', calendar: false }

export function CatalogTools({ discovery, update }: { discovery: Discovery; update: (next: Discovery) => void }) {
  const [expanded, expand] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  function close() {
    update({ ...discovery, query: '' })
    expand(false)
    if (trigger.current?.offsetWidth) trigger.current.focus()
    else field.current?.focus()
  }
  useEffect(() => { if (expanded) field.current?.focus() }, [expanded])
  return <>
    <button className="open-search" ref={trigger} aria-label="Tìm sự kiện" aria-expanded={expanded}
      onClick={() => expanded ? close() : expand(true)}><Search /></button>
    <form role="search" className="catalog-search" data-expanded={expanded}
      onSubmit={e => { e.preventDefault(); document.getElementById('upcoming')?.focus() }}>
      <Search aria-hidden="true" />
      <input type="search" aria-label="Tìm sự kiện" ref={field} placeholder="Tìm sự kiện"
        value={discovery.query} onChange={e => update({ ...discovery, query: e.target.value })}
        onKeyDown={e => { if (e.key === 'Escape') close() }} />
      {(expanded || discovery.query) && <button type="button" onClick={close} aria-label="Xóa tìm kiếm"><X /></button>}
    </form>
    <button className="calendar-toggle" aria-label="Lịch sự kiện" aria-pressed={discovery.calendar}
      onClick={() => update({ ...discovery, calendar: !discovery.calendar })}>
      <CalendarDays /><span>Lịch sự kiện</span>
    </button>
  </>
}

function Spotlight({ events }: { events: EventCard[] }) {
  const [index, select] = useState(() => Math.max(0, events.findIndex(e => artwork(e.name) === 'live')))
  const event = events[index]
  const touch = useRef<{x: number; y: number} | null>(null)
  const when = event.nextStartsAt && new Date(event.nextStartsAt)
  function cycle(delta: number) { select(i => (i + delta + events.length) % events.length) }
  return <section className="spotlight" aria-label="Sự kiện nổi bật"
    onTouchStart={e => { const t = e.touches[0]; touch.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null }}
    onTouchEnd={e => {
      if (!touch.current) return
      const t = e.changedTouches[0]
      const dx = t.clientX - touch.current.x
      if (Math.abs(dx) > Math.max(50, Math.abs(t.clientY - touch.current.y))) cycle(dx > 0 ? -1 : 1)
      touch.current = null
    }}>
    <Cover event={event} banner key={event.eventId} />
    <div className="spotlight-copy" aria-live="polite" aria-atomic="true">
      {artwork(event.name) === 'live'
        ? <p className="show-title">Đêm nhạc <img src={sunTitle} alt="Ánh Dương" width="1280" height="427" /></p>
        : <p className="show-title">{posterTitle(event.name)}</p>}
      <div className="show-info">
        {when && <><span><CalendarDays />{date.format(when)}</span><span><Clock3 />{time.format(when)}</span></>}
        {event.priceFrom != null && <span>Từ {money(event.priceFrom, 'đ')}</span>}
      </div>
      <a href={eventHref(event.eventId)} className="show-link">Xem sự kiện <ArrowRight /></a>
    </div>
    {events.length > 1 && <>
      <div className="slides">{events.map((e, i) =>
        <button key={e.eventId} onClick={() => select(i)} aria-label={'Trang ' + (i + 1) + ' trong ' + events.length}
          aria-pressed={i === index} />)}</div>
      <div className="slide-arrows">
        <button aria-label="Sự kiện trước" onClick={() => cycle(-1)}><ArrowLeft /></button>
        <button aria-label="Sự kiện tiếp theo" onClick={() => cycle(1)}><ArrowRight /></button>
      </div>
    </>}
  </section>
}

const categories = [
  ['Tất cả', LayoutGrid], ['Âm nhạc', Music], ['Workshop', Brush], ['Hội thảo', Mic], ['Khác', Ticket],
] as const

interface Schedule {
  eventId: string
  sessions: { startsAt: string }[]
}

// The list endpoint only includes the next start. Enrich just the three
// featured tickets from public schedules without blocking or refetching on filter changes.
function useFeaturedTimes(events: EventCard[]) {
  const [times, setTimes] = useState<Record<string, string>>({})
  useEffect(() => {
    const request = new AbortController()
    async function supplement(event: EventCard) {
      if (!event.nextStartsAt) return
      const next = new Date(event.nextStartsAt)
      try {
        const schedule = await readResource<Schedule>('/catalog/events/' + encodeURIComponent(event.eventId), {}, request.signal)
        if (request.signal.aborted || schedule?.eventId !== event.eventId) return
        const sameDay = schedule.sessions.map(s => new Date(s.startsAt))
          .filter(start => start >= next && date.format(start) === date.format(next))
          .sort((a, b) => a.getTime() - b.getTime())
        const hours = [...new Set(sameDay.map(start => time.format(start)))]
        if (hours.length > 1 && hours[0] === time.format(next)) {
          setTimes(previous => ({ ...previous, [event.eventId]: hours.slice(0, 2).join(' · ') }))
        }
      } catch {
        // A missing or unavailable schedule leaves the catalog's own time intact.
      }
    }
    for (const event of events.slice(0, 3)) void supplement(event)
    return () => request.abort()
  }, [events])
  return times
}

function EventTile({ event, hours }: { event: EventCard; hours?: string }) {
  const when = event.nextStartsAt && new Date(event.nextStartsAt)
  const [day, month] = when ? date.format(when).split('/') : []
  return <a className="event-card" href={eventHref(event.eventId)}>
    <div className="poster">
      <Cover event={event} />
      {when && <time className="day" dateTime={event.nextStartsAt!} aria-label={date.format(when)}>
        <b>{day}</b>Tháng {Number(month)}</time>}
    </div>
    <div className="ticket-info">
      <h2 title={event.name} aria-label={event.name}>{posterTitle(event.name)}</h2>
      {when && <div className="ticket-time"><Clock3 />{hours ?? time.format(when)}</div>}
      <div className="tear-line">
        {event.priceFrom != null && <strong>Từ {money(event.priceFrom, 'đ')}</strong>}
        <ArrowUpRight />
      </div>
    </div>
  </a>
}

function Results({ events, discovery, resetDiscovery }: {
  events: EventCard[]; discovery: Discovery; resetDiscovery?: () => void
}) {
  const [genre, setGenre] = useState('Tất cả')
  const [month, setMonth] = useState('')
  const [day, setDay] = useState('')
  const [list, setList] = useState(false)
  const hours = useFeaturedTimes(events)
  const query = searchable(discovery.query)
  const rows = events.map(event => {
    const stamp = event.nextStartsAt ? date.format(new Date(event.nextStartsAt)) : ''
    return { event, stamp, month: stamp.slice(3), genre: category(event.name) }
  })
  const months = [...new Set(rows.map(r => r.month).filter(Boolean))]
  const inMonth = rows.filter(r => !month || r.month === month)
  const days = [...new Set(inMonth.map(r => r.stamp).filter(Boolean))]
  const matches = inMonth.filter(r => (genre === 'Tất cả' || r.genre === genre) &&
    (!discovery.calendar || !day || r.stamp === day) && searchable(r.event.name).includes(query))
  const agenda = discovery.calendar
  const featured = events.slice(0, 3)
  const singleMonth = months.length === 1 && rows.every(row => row.month)
  return <>
    {!agenda && !query && <Spotlight events={featured} />}
    <div className="catalog-heading">
      <h1 tabIndex={-1} id="upcoming">{agenda ? 'Lịch sự kiện' : 'Sự kiện sắp tới'}</h1>
      {months.length > 0 && <label className="month-select">
        <CalendarDays />
        <select aria-label="Tháng diễn ra" value={singleMonth ? months[0] : month}
          onChange={e => { setMonth(e.target.value); setDay('') }}>
          {!singleMonth && <option value="">Tất cả tháng</option>}
          {months.map(m => <option key={m} value={m}>Tháng {Number(m.slice(0, 2))}, {m.slice(3)}</option>)}
        </select>
        <ChevronDown />
      </label>}
      {!agenda && <div className="view-controls">
        <button aria-label="Dạng lưới" aria-pressed={!list} onClick={() => setList(false)}><LayoutGrid /></button>
        <button aria-label="Dạng danh sách" aria-pressed={list} onClick={() => setList(true)}><List /></button>
      </div>}
    </div>
    {agenda && <div className="date-strip">
      <button aria-pressed={!day} onClick={() => setDay('')}>Tất cả ngày</button>
      {days.map(d => <button key={d} aria-pressed={day === d} onClick={() => setDay(d)}>{d}</button>)}
    </div>}
    <div className="genres" role="group" aria-label="Loại sự kiện">
      {categories.map(([label, Icon]) => (label !== 'Khác' || rows.some(r => r.genre === label)) &&
        <button key={label} aria-pressed={genre === label} onClick={() => setGenre(label)}><Icon />{label}</button>)}
    </div>
    {matches.length ? <ul className="event-grid" data-list={list || agenda} aria-label="Danh sách sự kiện">
      {matches.map(({ event }) => <li key={event.eventId}><EventTile event={event} hours={hours[event.eventId]} /></li>)}
    </ul> : <div className="empty"><p role="status">Không tìm thấy sự kiện phù hợp.</p>
      <button className="secondary" onClick={() => {
        setMonth(''); setDay(''); setGenre('Tất cả'); resetDiscovery?.()
      }}>Xóa bộ lọc</button>
    </div>}
  </>
}

export function Catalog({ discovery = initial, resetDiscovery }: { discovery?: Discovery; resetDiscovery?: () => void }) {
  return <section className="catalog-home">
    <CatalogResource<EventCard[]> path="/catalog/events" noun="sự kiện" read={readList<EventCard>}>
      {events => events.length
        ? <Results events={events} discovery={discovery} resetDiscovery={resetDiscovery} />
        : <div className="empty"><CalendarDays /><h1 tabIndex={-1}>Sự kiện sắp tới</h1>
          <p role="status">Chưa có sự kiện sắp tới.</p></div>}
    </CatalogResource>
  </section>
}
