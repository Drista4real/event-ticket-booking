import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowUpRight, CalendarDays, Heart, LogOut, ShieldCheck, Ticket, UserRound } from 'lucide-react'
import { ThemeButton } from '../ThemeButton'
import { AvatarEditor } from './AvatarEditor'
import type { Avatar } from './useAvatar'
import { CatalogResource, readList } from '../api/CatalogList'
import type { CustomerAccess } from '../bookings/BookingArea'
import {
  accountHref,
  bookingHref,
  eventHref,
  eventsHref,
  myBookingsHref,
  savedHref,
  securityHref,
} from '../bookings/bookingLinks'
import { bookedSeats, myBookingsPath, type BookingListEntry } from '../bookings/bookingList'
import { Cover, date, time, type EventCard } from '../catalog/EventArt'
import { useSavedEvents } from '../catalog/useSavedEvents'
import { PersonalInfo, Security, type AccountProps } from './AccountForms'
import { displayName, initials } from './profile'
import './account.css'

const pages = [
  { href: accountHref, label: 'Hồ sơ', Icon: UserRound },
  { href: myBookingsHref, label: 'Đơn vé', Icon: Ticket },
  { href: savedHref, label: 'Đã lưu', Icon: Heart },
  { href: securityHref, label: 'Bảo mật', Icon: ShieldCheck },
]

const month = new Intl.DateTimeFormat('en-GB', { month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' })

export default function Account({
  hash,
  access,
  avatar,
  signOut,
  ...props
}: AccountProps & { hash: string; access: CustomerAccess; avatar: Avatar; signOut: () => void }) {
  const { user } = props
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [hash])
  const joined = Date.parse(user.created_at)
  return (
    <div className="account">
      <h1 ref={heading} tabIndex={-1}>
        Tài khoản của tôi
      </h1>
      <div className="account-layout">
        <aside>
          <div className="account-pass">
            <div className="pass-owner">
              <AvatarEditor avatar={avatar} initials={initials(user)} />
              <div>
                <strong>{displayName(user)}</strong>
                {user.email}
              </div>
            </div>
            {Number.isFinite(joined) && (
              <div className="pass-date">
                Tham gia từ {month.format(joined)}
                <i aria-hidden="true" />
              </div>
            )}
          </div>
          <nav aria-label="Quản lý tài khoản">
            {pages.map(({ Icon, label, href }) => (
              <a key={href} href={href} aria-current={hash === href ? 'page' : undefined}>
                <Icon size={20} />
                {label}
              </a>
            ))}
          </nav>
          <div className="account-settings">
            <ThemeButton labeled />
            <button className="logout" onClick={signOut}><LogOut size={19} /> Đăng xuất</button>
          </div>
        </aside>
        <div className="account-content" key={hash}>
          {hash === savedHref ? (
            <SavedEvents userId={user.id} />
          ) : hash === securityHref ? (
            <Security {...props} />
          ) : (
            <>
              <PersonalInfo {...props} />
              <Upcoming access={access} />
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function Discover({ saved = false }: { saved?: boolean }) {
  const Icon = saved ? Heart : Ticket
  return (
    <div className="account-empty">
      <span>
        <Icon size={26} />
      </span>
      <div>
        <h3>{saved ? 'Chưa có sự kiện đã lưu' : 'Bạn chưa có vé sắp tới'}</h3>
        <p>
          {saved
            ? 'Nhấn biểu tượng trái tim trên sự kiện để lưu vào đây.'
            : 'Tìm một sự kiện bạn thích và chọn ghế ngay.'}
        </p>
      </div>
      <a className="primary" href={eventsHref}>
        Khám phá <ArrowRight size={17} />
      </a>
    </div>
  )
}

// Orders don't carry a cover. Match only an unambiguous public showing.
function TicketCover({ order }: { order: BookingListEntry }) {
  const [cover, setCover] = useState<EventCard>()
  const { eventName, sessionId, startsAt } = order
  useEffect(() => {
    const controller = new AbortController()
    readList<EventCard>('/catalog/events', {}, controller.signal)
      .then((events) => {
        const matches = events?.filter(
          (e) =>
            e.name === eventName &&
            (e.sessions?.some((s) => s.sessionId === sessionId) ||
              (e.nextStartsAt && Date.parse(e.nextStartsAt) === Date.parse(startsAt)))
        )
        if (matches?.length === 1 && !controller.signal.aborted) setCover(matches[0])
      })
      .catch(() => {
        /* Cover is optional. Keep the local poster if the catalog is unavailable. */
      })
    return () => controller.abort()
  }, [eventName, sessionId, startsAt])
  return <Cover banner event={cover ?? { name: eventName, imageUrl: null }} />
}

function Upcoming({ access }: { access: CustomerAccess }) {
  return (
    <section className="account-panel">
      <div className="account-heading">
        <h2>Vé sắp tới</h2>
        <a className="route-link" href={myBookingsHref}>
          Tất cả đơn <ArrowRight size={17} />
        </a>
      </div>
      <CatalogResource<BookingListEntry[]>
        {...access}
        path={myBookingsPath}
        noun="vé sắp tới"
        read={readList<BookingListEntry>}
      >
        {(orders) => {
          const now = Date.now()
          const next = orders
            .filter(
              (order) => order.status === 'CONFIRMED' && order.ticketCount > 0 && Date.parse(order.startsAt) > now
            )
            .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0]
          if (!next) return <Discover />
          return (
            <article className="account-item">
              <TicketCover key={next.bookingId} order={next} />
              <div>
                <h3>{next.eventName}</h3>
                <time dateTime={next.startsAt}>
                  <CalendarDays size={16} />
                  {time.format(new Date(next.startsAt))} · {date.format(new Date(next.startsAt))}
                </time>
                <p>Ghế {bookedSeats(next)}</p>
              </div>
              <a className="primary" href={bookingHref(next.bookingId)}>
                Xem vé <ArrowUpRight size={18} />
              </a>
            </article>
          )
        }}
      </CatalogResource>
    </section>
  )
}

function SavedEvents({ userId }: { userId: string }) {
  const { saved, toggle } = useSavedEvents(userId)
  return (
    <section className="account-panel">
      <h2>Sự kiện đã lưu</h2>
      <p>Bạn chỉ thấy các sự kiện đã lưu trên trình duyệt này.</p>
      {!saved.length ? (
        <Discover saved />
      ) : (
        <CatalogResource<EventCard[]> path="/catalog/events" noun="sự kiện" read={readList<EventCard>}>
          {(events) => {
            const available = events.filter((event) => saved.includes(event.eventId))
            if (!available.length) return <Discover saved />
            return available.map((event) => (
              <article className="account-item" key={event.eventId}>
                <Cover event={event} />
                <div>
                  <h3>
                    <a href={eventHref(event.eventId)}>{event.name}</a>
                  </h3>
                  {event.nextStartsAt && (
                    <time dateTime={event.nextStartsAt}>
                      <CalendarDays size={16} />
                      {time.format(new Date(event.nextStartsAt))} · {date.format(new Date(event.nextStartsAt))}
                    </time>
                  )}
                </div>
                <button
                  className="secondary"
                  aria-label={'Bỏ lưu ' + event.name}
                  onClick={() => toggle(event.eventId)}
                >
                  <Heart fill="currentColor" size={17} />
                  Bỏ lưu
                </button>
              </article>
            ))
          }}
        </CatalogResource>
      )}
    </section>
  )
}
