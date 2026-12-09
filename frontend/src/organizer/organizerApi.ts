import { useEffect, useState } from 'react'
import { readResource } from '../api/CatalogList'

export const organizerEventsPath = '/organizer/events'
export const organizerEventsHref = '#' + organizerEventsPath

export function organizerEventHref(id: string) {
  return organizerEventsHref + '/' + encodeURIComponent(id)
}

export function organizerRouteFromHash(hash: string) {
  const match = /^#\/organizer\/events(?:\/([a-z\d-]+)(\/stats)?)?$/i.exec(hash)
  return match ? { eventId: match[1], showStats: Boolean(match[2]) } : null
}

export interface EventSummary {
  id: string
  name: string
  state: 'DRAFT' | 'PUBLISHED'
}

export interface OrganizerEvent extends EventSummary {
  description: string | null
  location: string | null
}

export interface OrganizerSlot {
  id: string
  startsAt: string | null
  seatCount: number | null
  priceVnd: string | null
}

export interface OrganizerEventDetails extends OrganizerEvent {
  slots: OrganizerSlot[]
  coverVersion: string | null
}

export class OrganizerRequestError extends Error {
  constructor(readonly status: number, readonly field?: string, readonly issues?: unknown) {
    super('Organizer request failed')
  }
}

export async function organizerFetch(path: string, token: string, signal: AbortSignal, options?: RequestInit) {
  const headers = new Headers(options?.headers)
  headers.set('Authorization', 'Bearer ' + token)
  const response = await fetch('/api/v1' + path, { ...options, headers, signal, cache: 'no-store' })
  if (response.ok) return response
  const problem = response.status === 400 || response.status === 422 ? await response.json().catch(() => null) : null
  throw new OrganizerRequestError(response.status, typeof problem?.field === 'string' ? problem.field : undefined,
    problem?.errors)
}

export async function organizerRequest<T>(path: string, token: string, signal: AbortSignal, write?: {
  method: 'POST' | 'PATCH', data: object
}): Promise<T> {
  const options = write ? {
    method: write.method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(write.data)
  } : undefined
  const response = await organizerFetch(path, token, signal, options)
  return response.json()
}

export function useOrganizerCapability(token?: string) {
  const [allowedToken, setAllowedToken] = useState<string>()
  useEffect(() => {
    if (!token) {
      setAllowedToken(undefined)
      return
    }
    const request = new AbortController()
    void readResource<{ canOrganize: boolean }>('/me/capabilities', { token }, request.signal)
      .then(value => {
        if (!request.signal.aborted) setAllowedToken(value?.canOrganize === true ? token : undefined)
      })
      .catch(() => {
        if (!request.signal.aborted) setAllowedToken(undefined)
      })
    return () => request.abort()
  }, [token])
  return token !== undefined && token === allowedToken
}
