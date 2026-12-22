import { useDeferredValue, useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Drama,
  Film,
  Heart,
  LayoutGrid,
  List,
  MapPin,
  Mic2,
  Music2,
  Palette,
  Search,
  SlidersHorizontal,
  Ticket,
  Trophy,
  X,
  Check,
} from 'lucide-react'
import { CatalogResource, readList, readResource } from '../api/CatalogList'
import { eventHref, eventSessionHref } from '../bookings/bookingLinks'
import { money } from '../bookings/format'
import { artwork, category, Cover, date, posterTitle, time, type EventCard } from './EventArt'
import { categoryLabels, cityOf, eventPlace, featuredCities, matchesSearch, searchTerms } from './eventMetadata'
import { useSavedEvents } from './useSavedEvents'
import { Hero } from './Hero'
import { About, scrollToSection } from './About'
import './discovery.css'

type Overlay = 'city' | 'category' | 'saved'
export interface Discovery {
  query: string
  calendar: boolean
  city?: string
  genre?: string
  weekend?: boolean
  month?: string
  day?: string
  overlay?: Overlay
  savedCount?: number
}
type Controls = { discovery: Discovery; update: (next: Discovery) => void }
const initial: Discovery = { query: '', calendar: false }
const categories = [
  ['Tất cả', LayoutGrid, '#f1f2f5'],
  [categoryLabels.MUSIC, Music2, '#ffe1ea'],
  [categoryLabels.WORKSHOP, Palette, '#ffe9bf'],
  [categoryLabels.SPORT, Trophy, '#d9f3d1'],
  [categoryLabels.ART, Drama, '#e6dbff'],
  [categoryLabels.CONFERENCE, Mic2, '#d9ecff'],
  [categoryLabels.FILM, Film, '#ffded2'],
  [categoryLabels.OTHER, Ticket, '#eeeef2'],
] as const
const dayName = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', timeZone: 'Asia/Ho_Chi_Minh' })
function localDay(iso: string) {
  return date.format(new Date(iso))
}
function displayMonth(stamp: string) {
  return 'Tháng ' + Number(stamp.slice(0, 2)) + ', ' + stamp.slice(3)
}
function weekday(stamp: string) {
  const result = dayName.format(new Date(stamp.split('/').reverse().join('-') + 'T05:00Z'))
  return result[0].toUpperCase() + result.slice(1)
}
function href(e: EventCard) {
  return eventHref(e.eventId)
}

export function CatalogTools({ discovery: d, update }: Controls) {
  const field = useRef<HTMLInputElement>(null)
  function clear() {
    update({ ...d, query: '' })
    field.current?.focus()
    document.documentElement.scrollTop = 0
  }
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        event.key === '/' &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !d.overlay &&
        !(event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]'))
      ) {
        event.preventDefault()
        field.current?.focus()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [d.overlay])
  return (
    <>
      <button className="citybtn" onClick={() => update({ ...d, overlay: 'city' })}>
        <MapPin size={18} />
        <span className="city-label">{d.city || 'Toàn quốc'}</span>
        <ChevronDown size={15} />
      </button>
      <form
        role="search"
        className="find catalog-search"
        onSubmit={(e) => {
          e.preventDefault()
          document.getElementById('upcoming')?.focus({ preventScroll: true })
          if (d.query.trim()) document.documentElement.scrollTop = 0
          else scrollToSection('upcoming')
        }}
      >
        <label htmlFor="event-search">
          <Search size={20} aria-hidden="true" />
          <span className="sr-only">Tìm sự kiện</span>
        </label>
        <input
          id="event-search"
          ref={field}
          aria-keyshortcuts="/"
          type="search"
          autoComplete="off"
          placeholder="Tìm sự kiện, địa điểm…"
          value={d.query}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              clear()
            }
          }}
          onChange={(e) => {
            update({ ...d, query: e.target.value })
            if (document.documentElement.scrollTop) document.documentElement.scrollTop = 0
          }}
        />
        {d.query ? (
          <button className="circle" type="button" onClick={clear} aria-label="Xóa tìm kiếm">
            <X size={18} />
          </button>
        ) : <kbd aria-hidden="true">/</kbd>}
      </form>
      <button
        className="calbtn"
        aria-label="Lịch sự kiện"
        aria-pressed={d.calendar}
        onClick={() => {
          update({ ...d, calendar: !d.calendar, day: '' })
          document.documentElement.scrollTop = 0
        }}
      >
        <CalendarDays size={21} />
        <span>Lịch sự kiện</span>
      </button>
      <button className="savebtn" aria-label="Đã lưu" onClick={() => update({ ...d, overlay: 'saved' })}>
        <Heart size={21} />
        {!!d.savedCount && <b>{d.savedCount}</b>}
      </button>
    </>
  )
}

type Slot = { startsAt: string; sessionId?: string }
type Row = { event: EventCard; genre: string; city: string; slots: Slot[]; stamp: string }
function scheduleDays(rows: Row[]) {
  return [...new Set(rows.flatMap((r) => r.slots.map((s) => localDay(s.startsAt))))].sort((a, b) =>
    a.split('/').reverse().join('').localeCompare(b.split('/').reverse().join(''))
  )
}

function makeRow(event: EventCard, slots: Slot[]): Row {
  const stamp = event.nextStartsAt ? localDay(event.nextStartsAt) : ''
  return {
    event,
    city: cityOf(event),
    genre: category(event),
    stamp,
    slots: slots.length ? slots : event.nextStartsAt ? [{ startsAt: event.nextStartsAt }] : [],
  }
}

// Older servers only return the next start. Keep requests bounded during a rolling upgrade.
function useSchedules(events: EventCard[]) {
  const [extra, setExtra] = useState<Record<string, Slot[]>>({})
  useEffect(() => {
    const request = new AbortController()
    for (const event of events.slice(0, 3)) {
      if (event.sessions || !event.nextStartsAt) continue
      void readResource<EventCard>('/catalog/events/' + encodeURIComponent(event.eventId), {}, request.signal)
        .then((schedule) => {
          if (!request.signal.aborted && schedule?.eventId === event.eventId && schedule.sessions?.length) {
            const times = schedule.sessions
              .filter((s) => Date.parse(s.startsAt) >= Date.parse(event.nextStartsAt!))
              .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
            if (times.length) setExtra((prev) => ({ ...prev, [event.eventId]: times }))
          }
        })
        .catch(() => {
          /* Keep the catalog time when a detail is unavailable. */
        })
    }
    return () => request.abort()
  }, [events])
  return events.map((e) => makeRow(e, e.sessions ?? extra[e.eventId] ?? []))
}

function Categories({ rows, genre, choose }: { rows: Row[]; genre?: string; choose: (name: string) => void }) {
  const items = categories.filter(([name]) => name !== 'Khác' || name === genre || rows.some((r) => r.genre === name))
  return (
    <div
      role="toolbar"
      className="wrap categories"
      aria-label="Loại sự kiện"
      onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        const buttons = Array.from(event.currentTarget.querySelectorAll('button'))
        const i = buttons.indexOf(event.target as HTMLButtonElement)
        buttons[(i + buttons.length + (event.key === 'ArrowRight' ? 1 : -1)) % buttons.length]?.focus()
      }}
    >
      {items.map(([name, Icon, color]) => {
        const active = (genre || 'Tất cả') === name
        return (
          <button
            key={name}
            className={active ? 'chosen' : ''}
            aria-pressed={active}
            tabIndex={active ? 0 : -1}
            onClick={() => choose(name)}
          >
            <i style={{ backgroundColor: color }}>
              <Icon size={23} />
            </i>
            {name}
          </button>
        )
      })}
    </div>
  )
}

function Featured({ rows, reset }: { rows: Row[]; reset: () => void }) {
  if (rows.length < 3) return null
  const favorites = ['jazz', 'ballet', 'run']
  const picks = [...rows]
    .sort(
      (a, b) =>
        (favorites.includes(artwork(b.event.name)) ? 1 : 0) - (favorites.includes(artwork(a.event.name)) ? 1 : 0)
    )
    .slice(0, 3)
  if (favorites.every((name) => picks.some((r) => artwork(r.event.name) === name)))
    picks.sort((a, b) => favorites.indexOf(artwork(a.event.name)) - favorites.indexOf(artwork(b.event.name)))
  const month = picks[0].stamp.slice(3)
  return (
    <section className="wrap featured show">
      <div className="sectop">
        <h2>
          {month && picks.every((r) => r.stamp.endsWith(month))
            ? 'Tiêu điểm tháng ' + Number(month.slice(0, 2))
            : 'Sự kiện tiêu điểm'}
        </h2>
        <button className="textbtn" onClick={reset}>
          Tất cả sự kiện <ArrowUpRight size={18} />
        </button>
      </div>
      <div className="features">
        {picks.map(({ event: e, stamp, city }, i) => (
          <button
            key={e.eventId}
            className={'feature f' + i}
            onClick={() => {
              window.location.hash = href(e)
            }}
          >
            <Cover event={e} />
            <div>
              <span>
                {stamp.slice(0, 5)}
                {city && ' · ' + city}
              </span>
              <h3>
                {artwork(e.name) === 'jazz' ? (
                  <>
                    Jazz
                    <br />
                    bên sông
                  </>
                ) : artwork(e.name) === 'ballet' ? (
                  <>
                    Ballet
                    <br />
                    Mùa hoa nở
                  </>
                ) : (
                  posterTitle(e.name)
                )}
              </h3>
              <span className="smallmore">
                {e.priceFrom != null && rows.length > 3 ? 'Từ ' + money(e.priceFrom, 'đ') : 'Xem chi tiết'}
                <ArrowUpRight size={19} />
              </span>
            </div>
          </button>
        ))}
      </div>
    </section>
  )
}

function EventTile({ row, mini, saved, toggle }: { row: Row; mini: boolean; saved: boolean; toggle: () => void }) {
  const { event: e, stamp, slots, genre } = row
  const place = eventPlace(e)
  const hours = [
    ...new Set(slots.filter((s) => localDay(s.startsAt) === stamp).map((s) => time.format(new Date(s.startsAt)))),
  ].slice(0, 2)
  return (
    <li className={'event' + (mini ? ' mini' : '')}>
      <a className="cardbutton" href={href(e)}>
        <div className="poster">
          <Cover event={e} />
          {stamp && (
            <span className="stamp">
              {stamp.slice(0, 2)}
              <small>Tháng {Number(stamp.slice(3, 5))}</small>
            </span>
          )}
        </div>
        <div className="desc">
          {stamp && (
            <span className="miniDate">
              {weekday(stamp)}, {stamp.slice(0, 5)}
            </span>
          )}
          <h3 title={e.name} aria-label={e.name}>
            {posterTitle(e.name)}
          </h3>
          {!!hours.length && (
            <span className="line">
              <Clock3 size={16} />
              <span>
                {hours.join(' · ')}
                {e.category && <strong className={hours.length > 1 ? 'tile-category multiple' : 'tile-category'}> {genre}</strong>}
              </span>
            </span>
          )}
          {place && (
            <span className="line">
              <MapPin size={16} />
              <span title={place}>{place}</span>
            </span>
          )}
          <div className="tear">
            {e.priceFrom != null && <strong>Từ {money(e.priceFrom, 'đ')}</strong>}
            <ArrowUpRight size={21} />
          </div>
        </div>
      </a>
      <button
        className={'circle like ' + (saved ? 'hit' : '')}
        onClick={toggle}
        aria-label={(saved ? 'Bỏ lưu ' : 'Lưu ') + e.name}
        aria-pressed={saved}
      >
        <Heart size={19} fill={saved ? 'currentColor' : 'none'} />
      </button>
    </li>
  )
}

function ScheduleEvent({ row, day }: Readonly<{ row: Row; day: string }>) {
  const { event, slots, genre } = row
  const place = eventPlace(event)
  const today = slots.filter((slot) => localDay(slot.startsAt) === day)
  if (!today.length) return null
  return (
    <div className="slotline">
      <div className="thumb"><Cover event={event} /></div>
      <div className="slot-info">
        <div className="slot-meta">
          {genre !== 'Khác' && <strong>{genre}</strong>}
          {event.priceFrom != null && <span>Từ {money(event.priceFrom, 'đ')}</span>}
        </div>
        <h3>{posterTitle(event.name)}</h3>
        {place && (
          <span className="line">
            <MapPin size={16} aria-hidden="true" />
            {place}
          </span>
        )}
      </div>
      <div className="slots">
        {today.map((slot) => (
          <a
            className="pill"
            key={slot.sessionId || slot.startsAt}
            href={slot.sessionId ? eventSessionHref(event.eventId, slot.sessionId, false) : href(event)}
          >
            <time dateTime={slot.startsAt}>{time.format(new Date(slot.startsAt))}</time>
            <ArrowUpRight size={17} aria-hidden="true" />
          </a>
        ))}
      </div>
    </div>
  )
}

function Schedule({ rows, days }: Readonly<{ rows: Row[]; days: string[] }>) {
  const [selected, pick] = useState('')
  const strip = useRef<HTMLDivElement>(null)
  if (!days.length) return null
  const day = days.includes(selected) ? selected : days[0]
  const spansMonths = days[0].slice(3) !== days.at(-1)?.slice(3)
  function selectDay(index: number, focus = false) {
    const i = (index + days.length) % days.length
    pick(days[i])
    const target = strip.current?.querySelectorAll('button')[i]
    if (focus) target?.focus({ preventScroll: true })
    target?.scrollIntoView?.({
      behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      inline: 'center',
      block: 'nearest',
    })
  }
  return (
    <section className="schedule wrap section show" id="lich" aria-labelledby="schedule-title">
      <h2 id="schedule-title">Lịch sự kiện</h2>
      <div className="schedule-sheet">
        <div className="schedule-picker">
          <div className="navdays">
            <b aria-live="polite">{displayMonth(day.slice(3))}</b>
            {days.length > 1 && (
              <>
                <button className="circle outline" aria-label="Ngày trước" onClick={() => selectDay(days.indexOf(day) - 1)}>
                  <ChevronLeft size={20} />
                </button>
                <button className="circle outline" aria-label="Ngày tiếp theo" onClick={() => selectDay(days.indexOf(day) + 1)}>
                  <ChevronRight size={20} />
                </button>
              </>
            )}
          </div>
          <div className="dates" ref={strip}>
            {days.map((d, index) => (
              <button
                aria-label={'Xem ngày ' + d}
                key={d}
                aria-pressed={d === day}
                onClick={() => selectDay(index)}
                onKeyDown={(event) => {
                  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
                  event.preventDefault()
                  selectDay(index + (event.key === 'ArrowLeft' ? -1 : 1), true)
                }}
              >
                {weekday(d)}
                <strong>{d.slice(0, spansMonths ? 5 : 2)}</strong>
              </button>
            ))}
          </div>
        </div>
        <div className="schedule-events" aria-live="polite">
          {rows.map((row) => <ScheduleEvent key={row.event.eventId + day} row={row} day={day} />)}
        </div>
      </div>
    </section>
  )
}
function Options({
  rows,
  cities,
  d,
  apply,
  close,
  saved,
  toggle,
}: {
  rows: Row[]
  cities: string[]
  d: Discovery
  apply: (next: Discovery) => void
  close: () => void
  saved: string[]
  toggle: (id: string) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const previous = document.activeElement
    const modal = dialog.current
    modal?.showModal()
    return () => {
      modal?.close()
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true })
    }
  }, [])
  const isCity = d.overlay === 'city'
  const options = isCity ? ['Toàn quốc', ...cities] : categories.map((c) => c[0])
  const chosen = isCity ? d.city : d.genre
  const favorites = rows.filter((r) => saved.includes(r.event.eventId))
  return (
    <dialog
      ref={dialog}
      aria-labelledby="options-title"
      onCancel={close}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !e.nativeEvent.isComposing) {
          e.preventDefault()
          close()
        }
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="panel">
        <div className="inside">
          <h2 id="options-title">
            {d.overlay === 'saved' ? 'Sự kiện đã lưu' : isCity ? 'Chọn tỉnh, thành phố' : 'Danh mục'}
          </h2>
          <button className="circle close-modal" aria-label="Đóng" onClick={close}>
            <X />
          </button>
          {d.overlay === 'saved' ? (
            <>
              <p>
                {favorites.length
                  ? 'Đã lưu trên trình duyệt này.'
                  : 'Bạn chưa lưu sự kiện nào. Bấm biểu tượng trái tim trên thẻ sự kiện để lưu.'}
              </p>
              {favorites.map(({ event, stamp }) => (
                <div className="result" key={event.eventId}>
                  <a href={href(event)}>
                    <div className="resultpic">
                      <Cover event={event} />
                    </div>
                    <div>
                      <b>{event.name}</b>
                      <span>{stamp}</span>
                    </div>
                  </a>
                  <button
                    className="circle like hit"
                    aria-label={'Bỏ lưu ' + event.name}
                    onClick={() => toggle(event.eventId)}
                  >
                    <Heart fill="currentColor" size={19} />
                  </button>
                </div>
              ))}
            </>
          ) : (
            <div className="options">
              {options.map((label, i) => (
                <button key={label} aria-pressed={(chosen || options[0]) === label}
                  onClick={() => apply({ ...d, [isCity ? 'city' : 'genre']: i ? label : '' })}>
                  {isCity ? <MapPin /> : <Ticket />}
                  {label}
                  {(chosen || options[0]) === label && <Check />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </dialog>
  )
}

function Results({ events, discovery: d, update, account, query }: {
  events: EventCard[]
  account?: string
  query: string
} & Controls) {
  const [layout, setLayout] = useState<boolean>(),
    [all, setAll] = useState(false)
  const { saved, toggle } = useSavedEvents(account)
  const rows = useSchedules(events)
  const places = new Map<string, { label: string; count: number }>()
  for (const { city } of rows) {
    const key = searchTerms(city)
    if (!key) continue
    const place = places.get(key)
    if (place) place.count++
    else places.set(key, { label: city, count: 1 })
  }
  const cities = Array.from(places.values(), place => place.label).sort((a, b) => a.localeCompare(b, 'vi'))
  const count = rows.filter((r) => saved.includes(r.event.eventId)).length
  useEffect(() => {
    if (count !== (d.savedCount ?? 0)) update({ ...d, savedCount: count })
  }, [d, count, update])
  const list = layout ?? !!query
  const filtered = !!(d.city || d.genre || d.month || d.weekend || d.day)
  const days = scheduleDays(rows)
  const months = [...new Set(days.map((day) => day.slice(3)))]
  const matches = rows.flatMap((r) => {
    if (d.city && searchTerms(d.city) !== searchTerms(r.city)) return []
    if (d.genre && d.genre !== r.genre) return []
    if (!matchesSearch(r.event, r.genre, r.city, query)) return []
    const slots = r.slots.filter((slot) => {
      const day = localDay(slot.startsAt)
      return (
        (!d.month || day.slice(3) === d.month) &&
        (!d.day || day === d.day) &&
        (!d.weekend || [0, 6].includes(new Date(day.split('/').reverse().join('-') + 'T05:00Z').getUTCDay()))
      )
    })
    if (!slots.length && (d.month || d.day || d.weekend)) return []
    return [{ ...r, slots, stamp: slots.length ? localDay(slots[0].startsAt) : r.stamp }]
  })
  const filterKey = [query, d.genre, d.city, d.weekend, d.day, d.month, d.calendar].join(':')
  useEffect(() => {
    setAll(false)
  }, [filterKey])
  const full = events.length > 0 && !query && !d.calendar
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) {
            entry.target.classList.add('appear')
            observer.unobserve(entry.target)
          }
      },
      { rootMargin: '0px 0px 40px' }
    )
    const targets = '.catalog-home :is(.show, .feature, #events.show .event):not(.appear)'
    document.querySelectorAll(targets).forEach((el) => {
      el.classList.add('observed')
      observer.observe(el)
    })
    return () => observer.disconnect()
  }, [full, events, all, filterKey, matches.length])
  function apply(next: Discovery) {
    update({ ...next, overlay: undefined, savedCount: count })
    scrollToSection('events')
  }
  function reset() {
    apply(initial)
  }
  if (!events.length)
    return (
      <>
        <div id="events" className="empty">
          <CalendarDays />
          <h1 tabIndex={-1}>Sự kiện sắp tới</h1>
          <p role="status">Chưa có sự kiện sắp tới.</p>
        </div>
        {d.overlay && (
          <Options
            rows={rows}
            cities={cities}
            d={d}
            apply={apply}
            saved={saved}
            toggle={toggle}
            close={() => update({ ...d, overlay: undefined })}
          />
        )}
      </>
    )
  const categoriesBar = (
    <Categories
      rows={rows}
      genre={d.genre}
      choose={(name) => apply({ ...d, genre: name === 'Tất cả' ? '' : name })}
    />
  )
  const featured =
    events.length > 3 && ['live', 'jazz', 'moon'].every((id) => events.some((e) => artwork(e.name) === id))
      ? ['live', 'jazz', 'moon'].map((id) => events.find((e) => artwork(e.name) === id)!)
      : events
  return (
    <>
      {full && (
        <>
          <Hero events={featured} overlay={!!d.overlay} />
          {categoriesBar}
          <Featured rows={rows} reset={reset} />
        </>
      )}
      <section id="events" className={'wrap section' + (full ? ' show' : query ? ' search-results' : '')}>
        <div className="sectop">
          <h1 id="upcoming" tabIndex={-1} aria-live="polite">
            {d.calendar ? 'Lịch sự kiện' : query ? 'Kết quả tìm kiếm' : 'Sự kiện sắp tới'}
            {(query || filtered) && <small>{matches.length} sự kiện phù hợp</small>}
          </h1>
          {!d.calendar && (
            <div className="switch">
              <button aria-label="Dạng lưới" aria-pressed={!list} onClick={() => setLayout(false)}>
                <LayoutGrid size={20} />
              </button>
              <button aria-label="Dạng danh sách" aria-pressed={list} onClick={() => setLayout(true)}>
                <List size={20} />
              </button>
            </div>
          )}
        </div>
        {!full && !query && categoriesBar}
        <div className="filters">
          <button
            className={'pill ' + (d.genre ? 'on' : '')}
            onClick={() => update({ ...d, overlay: 'category' })}
            aria-label="Lọc theo danh mục"
          >
            <SlidersHorizontal size={17} />
            {d.genre || 'Danh mục'}
            <ChevronDown size={14} />
          </button>
          <button
            className={'pill ' + (d.city ? 'on' : '')}
            onClick={() => update({ ...d, overlay: 'city' })}
            aria-label="Lọc theo thành phố"
          >
            <MapPin size={17} />
            <span className="city-label">{d.city || 'Toàn quốc'}</span>
            <ChevronDown size={14} />
          </button>
          <button
            className="pill"
            aria-pressed={!!d.weekend}
            onClick={() => update({ ...d, weekend: !d.weekend })}
          >
            <CalendarDays size={17} />
            Cuối tuần
          </button>
          {months.length > 1 && (
            <label className="pill">
              <select
                aria-label="Tháng diễn ra"
                value={d.month || ''}
                onChange={(e) => update({ ...d, month: e.target.value, day: '' })}
              >
                <option value="">Tất cả tháng</option>
                {months.map((m) => (
                  <option key={m} value={m}>
                    {displayMonth(m)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {filtered && (
            <button className="clear" onClick={reset}>
              Xóa bộ lọc
            </button>
          )}
        </div>
        {d.calendar && (
          <div className="filters">
            <button className="pill" aria-pressed={!d.day} onClick={() => update({ ...d, day: '' })}>
              Tất cả ngày
            </button>
            {days
              .filter((day) => !d.month || day.endsWith(d.month))
              .map((day) => (
                <button
                  key={day}
                  className="pill"
                  aria-pressed={d.day === day}
                  onClick={() => update({ ...d, day })}
                >
                  {day}
                </button>
              ))}
          </div>
        )}
        <ul
          className={'catalog ' + (list || d.calendar ? 'list' : '')}
          aria-label="Danh sách sự kiện"
        >
          {matches.slice(0, all || d.calendar ? matches.length : 8).map((r) => (
            <EventTile
              key={r.event.eventId}
              row={r}
              mini={list || d.calendar}
              saved={saved.includes(r.event.eventId)}
              toggle={() => toggle(r.event.eventId)}
            />
          ))}
        </ul>
        {!matches.length && (
          <div className="empty">
            <Search />
            <p role="status">Không tìm thấy sự kiện phù hợp.</p>
            {query && (
              <>
                <p>Thử tên sự kiện ngắn hơn hoặc tìm theo địa điểm.</p>
                {!filtered && <button className="btn outline" onClick={reset}>Xóa bộ lọc</button>}
              </>
            )}
          </div>
        )}
        {!all && !d.calendar && matches.length > 8 && (
          <div className="center">
            <button className="btn outline" onClick={() => setAll(true)}>
              Xem thêm {matches.length - 8} sự kiện <ChevronDown size={18} />
            </button>
          </div>
        )}
      </section>
      {full && (
        <>
          <Schedule rows={matches} days={filtered ? scheduleDays(matches) : days} />
          {cities.length > 0 && <section className="wrap section places show">
            <div className="sectop">
              <h2>Khám phá theo tỉnh, thành</h2>
            </div>
            <div className="placegrid">
              {featuredCities.map((city, i) => places.has(searchTerms(city)) && (
                <button key={city} onClick={() => apply({ ...initial, city })}>
                  <span className="art location">
                    <span className="sprite bg-locations" style={{ backgroundPosition: i * 50 + '% 0%' }} />
                  </span>
                  <div>
                    <h3>{city}</h3>
                    <span>{places.get(searchTerms(city))?.count} sự kiện</span>
                  </div>
                  <i className="circle">
                    <ArrowUpRight size={22} />
                  </i>
                </button>
              ))}
            </div>
            <div className="other-cities">
              {cities.filter(city => !featuredCities.includes(city)).map(city =>
                <button className="pill" key={city} onClick={() => apply({ ...initial, city })}>
                  <MapPin size={17} />{city} · {places.get(searchTerms(city))?.count} sự kiện
                </button>
              )}
            </div>
          </section>}
        </>
      )}
      {d.overlay && (
        <Options
          rows={rows}
          cities={cities}
          d={d}
          apply={apply}
          saved={saved}
          toggle={toggle}
          close={() => update({ ...d, overlay: undefined })}
        />
      )}
    </>
  )
}

export function Catalog({
  discovery = initial,
  update = () => {},
  account,
}: {
  discovery?: Discovery
  update?: Controls['update']
  account?: string
}) {
  const query = useDeferredValue(searchTerms(discovery.query))
  return (
    <section className="catalog-home">
      <CatalogResource<EventCard[]> path="/catalog/events" noun="sự kiện" read={readList<EventCard>}>
        {(events) => (
          <>
            <Results events={events} discovery={discovery} query={query} update={update} account={account} />
            {!query && (
              <About
                signedIn={!!account}
                reset={() => {
                  update(initial)
                  scrollToSection('events')
                }}
              />
            )}
          </>
        )}
      </CatalogResource>
    </section>
  )
}
