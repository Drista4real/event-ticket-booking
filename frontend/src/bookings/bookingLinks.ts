import { useSyncExternalStore } from 'react'
import { adminRouteFromHash } from '../admin/adminRoutes'

export const eventsHref = '#/'
export const signInHref = '#/sign-in'
export const myBookingsHref = '#/bookings'

export const accountHref = '#/account'
export const securityHref = '#/account/security'
export const savedHref = '#/account/saved'

export function isAccountHref(hash: string) {
  return hash === accountHref || hash === securityHref || hash === savedHref
}

export interface HoldConfirmation {
  eventName: string
  sessionId: string
  startsAt: string
  seats: SeatChoice[]
}

export interface SeatChoice {
  seatId: string
  seatNumber: string
  price: string
  currency: string
}

export type SignInToHold = (choice: HoldConfirmation, rejectedToken?: string) => void

export type UnresolvedHold = Pick<HoldConfirmation, 'sessionId' | 'seats'>
export type SetHoldUnresolved = (hold: UnresolvedHold, unresolved: boolean) => void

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

export function eventSessionHref(eventId: string, sessionId: string, demo: boolean) {
  const event = demo ? '#/demo/events/' + encodeURIComponent(eventId) : eventHref(eventId)
  return event + '/sessions/' + encodeURIComponent(sessionId)
}

export function eventRouteFromHash(hash: string) {
  const match = /^#\/(demo\/)?events\/([a-z\d-]+)(?:\/sessions\/([a-z\d-]+))?$/i.exec(hash)
  return match ? { demo: Boolean(match[1]), eventId: match[2], sessionId: match[3] } : null
}

export function needsSignIn(hash: string) {
  return isAccountHref(hash) || hash === myBookingsHref || bookingIdFromHash(hash) !== null || eventRouteFromHash(hash)?.demo === true
    || adminRouteFromHash(hash) !== null
}

export function signInReturnHref(hash: string) {
  return eventRouteFromHash(hash) || needsSignIn(hash) ? hash : eventsHref
}

function subscribeToHashChange(callback: () => void) {
  window.addEventListener('hashchange', callback)
  return () => window.removeEventListener('hashchange', callback)
}

const currentHash = () => window.location.hash

export function useBookingHash() {
  return useSyncExternalStore(subscribeToHashChange, currentHash)
}
