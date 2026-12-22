import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { adminRouteFromHash } from '../admin/adminRoutes'
import type { Access } from '../api/CatalogList'
import { EventDetails } from '../catalog/Catalog'
import { Catalog, type Discovery } from '../catalog/Discovery'
import { organizerRouteFromHash } from '../organizer/organizerApi'
import { Booking } from './Booking'
import { MyBookings } from './MyBookings'
import { bookingHref, bookingIdFromHash, eventRouteFromHash, myBookingsHref, useBookingHash,
  type HoldConfirmation, type SignInToHold, type UnresolvedHold } from './bookingLinks'

export type CustomerAccess = Access & { userId: string }

const SeatStats = lazy(() => import('../organizer/SeatStats'))
const OrganizerArea = lazy(() => import('../organizer/OrganizerArea').then(m => ({ default: m.OrganizerArea })))
const AdminArea = lazy(() => import('../admin/AdminArea'))

export function BookingArea({ access, onSignIn, resume, onResumeHandled, discovery, updateDiscovery }: {
  discovery?: Discovery, updateDiscovery?: (value:Discovery) => void
  access?: CustomerAccess, onSignIn: SignInToHold, resume?: HoldConfirmation, onResumeHandled?: () => void
}) {
  const hash = useBookingHash()
  const bookingId = bookingIdFromHash(hash)
  const event = eventRouteFromHash(hash)
  const organizer = organizerRouteFromHash(hash)
  const admin = adminRouteFromHash(hash)
  const previousRoute = useRef(hash)
  const view = useRef<HTMLDivElement>(null)
  const [unresolvedHolds, setUnresolvedHolds] = useState<UnresolvedHold[]>([])

  useEffect(() => {
    if (previousRoute.current === hash) return
    previousRoute.current = hash
    view.current?.querySelector('h1')?.focus()
  }, [hash])

  function openNewBooking(id: string) {
    window.location.hash = bookingHref(id)
  }

  function setHoldUnresolved(hold: UnresolvedHold, unresolved: boolean) {
    setUnresolvedHolds(current => {
      const remaining = current.filter(item => item.sessionId !== hold.sessionId || item.seatId !== hold.seatId)
      return unresolved ? [...remaining, hold] : remaining
    })
  }

  if (access && admin) {
    return <Suspense fallback={<p role="status">Đang mở trang quản trị…</p>}>
      <AdminArea key={hash} access={access} eventId={admin.eventId} />
    </Suspense>
  }

  if (access && organizer) {
    return <div ref={view}>
      <Suspense fallback={<p role="status">Đang tải {organizer.showStats ? 'thống kê' : 'sự kiện'}…</p>}>
        {organizer.showStats && organizer.eventId
          ? <SeatStats key={hash} access={access} eventId={organizer.eventId} />
          : <OrganizerArea key={hash} access={access} eventId={organizer.eventId} />}
      </Suspense>
    </div>
  }

  return <div ref={view}>
    {access && bookingId ? <Booking key={access.userId + ':' + bookingId} {...access} bookingId={bookingId} />
      : access && hash === myBookingsHref ? <MyBookings key={access.userId} {...access} />
        : event ? <EventDetails key={hash} {...event} access={access} onSignIn={onSignIn} onHeld={openNewBooking}
          resume={resume} onResumeHandled={onResumeHandled}
          unresolvedHolds={unresolvedHolds} setHoldUnresolved={setHoldUnresolved} />
          : <Catalog discovery={discovery} update={updateDiscovery} account={access?.userId} />}
  </div>
}
