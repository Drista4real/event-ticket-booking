import { useEffect, useState } from 'react'
import { readResource } from '../api/CatalogList'

export const organizerEventsPath = '/organizer/events'
export const organizerEventsHref = '#' + organizerEventsPath

export function organizerRouteFromHash(hash: string) {
  const match = /^#\/organizer\/events(?:\/([a-z\d-]+))?$/i.exec(hash)
  return match ? { eventId: match[1] } : null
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

export class OrganizerRequestError extends Error {
  constructor(readonly status: number) {
    super('Organizer request failed')
  }
}

export async function organizerRequest<T>(path: string, token: string, signal: AbortSignal, write?: {
  method: 'POST' | 'PATCH', data: object
}): Promise<T> {
  const headers = new Headers({ Authorization: 'Bearer ' + token })
  if (write) headers.set('Content-Type', 'application/json')
  const response = await fetch('/api/v1' + path, {
    headers, signal, cache: 'no-store', method: write?.method,
    body: write ? JSON.stringify(write.data) : undefined
  })
  if (!response.ok) throw new OrganizerRequestError(response.status)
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
