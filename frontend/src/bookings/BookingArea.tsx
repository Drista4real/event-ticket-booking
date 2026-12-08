import { useEffect, useRef } from 'react'
import type { Access } from '../api/CatalogList'
import { Catalog, EventDetails } from '../catalog/Catalog'
import { Booking } from './Booking'
import { MyBookings } from './MyBookings'
import { bookingHref, bookingIdFromHash, eventRouteFromHash, myBookingsHref, useBookingHash } from './bookingLinks'

export type CustomerAccess = Access & { userId: string }

export function BookingArea({ access, onSignIn }: { access?: CustomerAccess, onSignIn: () => void }) {
  const hash = useBookingHash()
  const bookingId = bookingIdFromHash(hash)
  const event = eventRouteFromHash(hash)
  const previousRoute = useRef(hash)
  const view = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (previousRoute.current === hash) return
    previousRoute.current = hash
    view.current?.querySelector('h1')?.focus()
  }, [hash])

  function openNewBooking(id: string) {
    window.location.hash = bookingHref(id)
  }

  return <div ref={view}>
    {access && bookingId ? <Booking key={bookingId} {...access} bookingId={bookingId} />
      : access && hash === myBookingsHref ? <MyBookings {...access} />
        : event ? <EventDetails key={hash} {...event} access={access} onSignIn={onSignIn} onHeld={openNewBooking} />
          : <Catalog />}
  </div>
}
