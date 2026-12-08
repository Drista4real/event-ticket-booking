import { useSyncExternalStore } from 'react'

export const eventsHref = '#/'
export const signInHref = '#/sign-in'
export const myBookingsHref = '#/bookings'

export function bookingHref(id: string) {
  return myBookingsHref + '/' + encodeURIComponent(id)
}

export function bookingIdFromHash(hash: string) {
  const prefix = myBookingsHref + '/'
  if (!hash.startsWith(prefix)) return null
  try {
    return decodeURIComponent(hash.slice(prefix.length)) || null
  } catch {
    return null
  }
}

export function eventHref(id: string) {
  return '#/events/' + encodeURIComponent(id)
}

export function eventRouteFromHash(hash: string) {
  const match = /^#\/(demo\/)?events\/([a-z\d-]+)$/i.exec(hash)
  return match ? { demo: Boolean(match[1]), eventId: match[2] } : null
}

export function needsSignIn(hash: string) {
  return hash === myBookingsHref || bookingIdFromHash(hash) !== null || eventRouteFromHash(hash)?.demo === true
}

function subscribeToHashChange(callback: () => void) {
  window.addEventListener('hashchange', callback)
  return () => window.removeEventListener('hashchange', callback)
}

const currentHash = () => window.location.hash

export function useBookingHash() {
  return useSyncExternalStore(subscribeToHashChange, currentHash)
}
