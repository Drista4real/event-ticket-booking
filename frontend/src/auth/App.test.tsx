import { act, cleanup, render, screen } from '@testing-library/react'
import { createClient, type AuthChangeEvent, type Session } from '@supabase/supabase-js'
import { afterEach, expect, it, vi } from 'vitest'
import { App } from './App'

afterEach(() => { cleanup(); window.history.replaceState(null, '', '/'); vi.unstubAllGlobals() })

function sessionFor(id: string): Session {
  return { access_token: id, refresh_token: 'refresh', token_type: 'bearer', expires_in: 3600,
    user: { id, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } }
}

it('keeps the new account when a logout triggered by the old token finishes late', async () => {
  window.history.replaceState(null, '', '/#/bookings')
  const client = createClient('https://example.test', 'test-public-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  })
  let emit!: (event: AuthChangeEvent, value: Session | null) => void
  const subscription = client.auth.onAuthStateChange(() => {})
  subscription.data.subscription.unsubscribe()
  vi.spyOn(client.auth, 'onAuthStateChange').mockImplementation(callback => {
    emit = callback
    callback('INITIAL_SESSION', sessionFor('lan'))
    return subscription
  })
  let finishLogout!: () => void
  vi.spyOn(client.auth, 'signOut').mockImplementation(() => new Promise(resolve => {
    finishLogout = () => resolve({error: null})
  }))
  vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
    expect(url).toBe('/api/v1/bookings')
    const token = new Headers(options.headers).get('Authorization')
    if (token === 'Bearer lan') return new Response(null, {status: 401})
    return Response.json([{ bookingId: 'one', eventName: 'Sự kiện của Minh', startsAt: '2027-01-20T12:00:00Z',
      bookedPrice: '150000', currency: 'VND', seatNumber: 'A01', status: 'CONFIRMED',
      expiresAt: '2027-01-20T11:00:00Z', ticketCount: 1 }])
  })
  render(<App client={client} />)
  await screen.findByText(/Đang xử lý/)
  await act(async () => { emit('SIGNED_IN', sessionFor('minh')); finishLogout() })
  expect(await screen.findByRole('link', {name: /Sự kiện của Minh/})).toBeDefined()
  expect(screen.queryByText('Sự kiện của Lan')).toBeNull()
})
