import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { Access } from '../api/CatalogList'
import { Catalog } from '../catalog/Catalog'
import { Booking } from './Booking'
import { MyBookings } from './MyBookings'
import { bookingHref, bookingIdFromHash, eventsHref, myBookingsHref } from './bookingLinks'

function subscribeToHashChange(callback: () => void) {
  window.addEventListener('hashchange', callback)
  return () => window.removeEventListener('hashchange', callback)
}

const currentHash = () => window.location.hash

export function BookingArea({ userId, ...access }: Access & { userId: string }) {
  const hash = useSyncExternalStore(subscribeToHashChange, currentHash)
  const storageKey = 'active-booking:' + userId
  const bookingId = bookingIdFromHash(hash) ?? (!hash ? localStorage.getItem(storageKey) : null)
  const historyPage = hash === myBookingsHref
  const activeRoute = bookingId ? bookingHref(bookingId) : historyPage ? myBookingsHref : eventsHref
  const previousRoute = useRef(activeRoute)
  const view = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!hash) window.location.replace(activeRoute)
  }, [hash, activeRoute])

  useEffect(() => {
    if (previousRoute.current === activeRoute) return
    previousRoute.current = activeRoute
    view.current?.querySelector('h1')?.focus()
  }, [activeRoute])

  function openNewBooking(id: string) {
    localStorage.setItem(storageKey, id)
    window.location.hash = bookingHref(id)
  }

  function forgetActiveBooking() {
    localStorage.removeItem(storageKey)
  }

  return <>
    <nav className="booking-nav" aria-label="Điều hướng đặt vé">
      <a href={eventsHref} onClick={forgetActiveBooking}
        aria-current={activeRoute === eventsHref ? 'page' : undefined}>Sự kiện</a>
      <a href={myBookingsHref} aria-current={historyPage ? 'page' : undefined}>Đơn/vé của tôi</a>
    </nav>
    <div ref={view}>
      {bookingId ? <Booking key={bookingId} {...access} userId={userId} bookingId={bookingId} onBack={forgetActiveBooking} />
        : historyPage ? <MyBookings {...access} />
          : <Catalog {...access} onHeld={openNewBooking} />}
    </div>
  </>
}
