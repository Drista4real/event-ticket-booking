export const eventsHref = '#/'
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
