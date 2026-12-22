export const adminHref = '#/admin'

export function adminEventHref(id: string) {
  return adminHref + '/events/' + encodeURIComponent(id)
}

export function adminRouteFromHash(hash: string) {
  const match = /^#\/admin(?:\/events\/([a-z\d-]+)(\/check-in)?)?$/i.exec(hash)
  return match ? { eventId: match[1], checkIn: Boolean(match[2]) } : null
}
