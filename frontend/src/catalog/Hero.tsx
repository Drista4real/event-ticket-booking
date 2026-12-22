import { useState, useRef, useEffect } from 'react'
import { CalendarDays, Clock3, ArrowRight, MapPin, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import { money } from '../bookings/format'
import { eventHref } from '../bookings/bookingLinks'
import { Cover, date, time, artwork, posterTitle, type EventCard } from './EventArt'
import sunTitle from '../assets/sun-title.webp'
import { cityOf } from './eventMetadata'

const motion = () => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
export function Hero({ events, overlay }: { events: EventCard[]; overlay: boolean }) {
  const slides = events.slice(0, 3)
  const [i, setSlide] = useState(() =>
      Math.max(
        0,
        slides.findIndex((e) => artwork(e.name) === 'live')
      )
    ),
    [auto, setAuto] = useState(motion),
    [hover, setHover] = useState(false),
    [visible, setVisible] = useState(true),
    [focus, setFocus] = useState(false)
  const touch = useRef<React.Touch | null>(null),
    hero = useRef<HTMLElement>(null)
  const playing = auto && !hover && visible && !focus && !overlay
  function jump(n: number) {
    const next = (n + slides.length) % slides.length
    setSlide(next)
    return next
  }
  useEffect(() => {
    if (!hero.current || typeof IntersectionObserver === 'undefined' || typeof matchMedia === 'undefined') return
    const observer = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.15 })
    observer.observe(hero.current)
    const pref = matchMedia('(prefers-reduced-motion: reduce)')
    const change = () => {
      if (pref.matches) setAuto(false)
    }
    pref.addEventListener('change', change)
    return () => {
      observer.disconnect()
      pref.removeEventListener('change', change)
    }
  }, [])

  const e = slides[i] ?? slides[0]
  const when = e.nextStartsAt ? new Date(e.nextStartsAt) : null
  const sun = artwork(e.name) === 'live'
  const title = posterTitle(e.name)
  const place = cityOf(e) || e.location
  const style = sun ? 0 : artwork(e.name) === 'moon' ? 2 : 1
  return (
    <div className="hero-stage">
      <div className="poster-light wrap" key={e.eventId} aria-hidden="true">
        <Cover event={e} banner />
      </div>
      <section
        ref={hero}
        className={'hero wrap slide' + style + (!auto ? ' paused' : '')}
        aria-label="Sự kiện nổi bật"
        aria-roledescription="trình chiếu"
        onMouseEnter={(e) => {
          if (window.matchMedia?.('(hover:hover)').matches) setHover(true)
        }}
        onMouseLeave={() => setHover(false)}
        onFocus={(e) => {
          if (e.target.matches(':focus-visible')) setFocus(true)
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false)
        }}
        onKeyDown={(ev) => {
          if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
            ev.preventDefault()
            const next = jump(i + (ev.key === 'ArrowLeft' ? -1 : 1))
            if (ev.target instanceof HTMLElement && ev.target.closest('.meter [aria-current]')) {
              hero.current?.querySelectorAll<HTMLButtonElement>('.meter [aria-current]')[next]?.focus()
            }
          }
        }}
        onTouchStart={(ev) => {
          touch.current = ev.touches.length === 1 ? ev.touches[0] : null
        }}
        onTouchEnd={(ev) => {
          if (!touch.current) return
          let x = touch.current.clientX - ev.changedTouches[0].clientX,
            y = touch.current.clientY - ev.changedTouches[0].clientY
          if (Math.abs(x) > 44 && Math.abs(x) > Math.abs(y) * 1.3) jump(i + (x > 0 ? 1 : -1))
        }}
      >
        <div className="scene" key={i}>
          <Cover event={e} banner />
        </div>
        <div className="sparks" aria-hidden="true">
          {Array.from({ length: 12 }, (_, n) => (
            <i
              key={n}
              style={{
                left: 40 + n * 4 + '%',
                animationDelay: -n * 1.7 + 's',
                animationDuration: 7 + n * 0.35 + 's',
              }}
            />
          ))}
        </div>
        <div className="hero-body" key={'slide' + i} aria-live={auto ? 'off' : 'polite'}>
          <h2 className={'headline' + (sun ? ' sun-copy' : '')} aria-label={e.name} title={e.name}>
            {sun ? (
              <>
                Đêm nhạc <img className="sun" src={sunTitle} alt="Ánh Dương" />
              </>
            ) : title === 'Jazz bên sông' ? (
              <>
                Jazz
                <br />
                <em>bên sông</em>
              </>
            ) : title === 'Lễ hội Trăng Xanh' ? (
              <>
                Lễ hội
                <br />
                <em>Trăng Xanh</em>
              </>
            ) : (
              title
            )}
          </h2>
          <div className="facts">
            {when && (
              <>
                <span>
                  <CalendarDays size={18} />
                  {date.format(when)}
                </span>
                <b />
                <span>
                  <Clock3 size={18} />
                  {time.format(when)}
                </span>
              </>
            )}
            {place && (
              <>
                <b />
                <span>
                  <MapPin size={18} />
                  <span className="venue">{place}</span>
                </span>
              </>
            )}
          </div>
          <div className="hero-actions">
            <a className="btn white" href={eventHref(e.eventId)}>
              Xem sự kiện <ArrowRight size={20} />
            </a>
            {e.priceFrom != null && <strong>Từ {money(e.priceFrom, 'đ')}</strong>}
          </div>
        </div>
        {slides.length > 1 && (
          <>
            <div className="meter">
              <button
                hidden={!motion()}
                className="play"
                aria-label={auto ? 'Tạm dừng trình chiếu' : 'Phát trình chiếu'}
                onClick={() => {
                  setAuto(!auto)
                  setFocus(false)
                  setHover(false)
                }}
              >
                {auto ? <Pause size={15} /> : <Play size={15} />}
              </button>
              {slides.map((n, k) => (
                <button
                  key={n.eventId}
                  aria-label={'Chuyển đến ' + n.name}
                  aria-current={k === i}
                  tabIndex={k === i ? 0 : -1}
                  onClick={() => jump(k)}
                >
                  <i>
                    {k === i && (
                      <u
                        style={{ animationPlayState: playing ? 'running' : 'paused' }}
                        onAnimationEnd={() => jump(i + 1)}
                      />
                    )}
                  </i>
                </button>
              ))}
            </div>
            <div className="arrows">
              <button className="circle" aria-label="Sự kiện trước" onClick={() => jump(i - 1)}>
                <ChevronLeft />
              </button>
              <button className="circle" aria-label="Sự kiện tiếp theo" onClick={() => jump(i + 1)}>
                <ChevronRight />
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
