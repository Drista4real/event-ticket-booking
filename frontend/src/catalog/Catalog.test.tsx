import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createClient } from '@supabase/supabase-js'
import { afterEach, expect, it, vi } from 'vitest'
import { App } from '../auth/App'

afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
})

const startsAt = '2027-01-20T12:00:00Z'
const events = [
  { eventId: 'workshop', name: 'Workshop làm gốm', nextStartsAt: startsAt, priceFrom: '150000.00', imageUrl: '/broken.jpg' },
  { eventId: 'concert', name: 'Đêm nhạc Ánh Dương', nextStartsAt: startsAt, priceFrom: '250000.00', imageUrl: null },
  { eventId: 'talk', name: 'Hội thảo Thiết kế đô thị', nextStartsAt: startsAt, priceFrom: null, imageUrl: null },
]
const sessions = [{ sessionId: 'early', startsAt }, { sessionId: 'late', startsAt: '2027-01-20T14:00:00Z' }]

function start(fetcher: typeof fetch, hash = '#/', sessionReady = true) {
  window.history.replaceState(null, '', '/' + hash)
  vi.stubGlobal('fetch', fetcher)
  const client = createClient('https://example.test', 'test-public-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  })
  vi.spyOn(client.auth, 'onAuthStateChange').mockImplementation(callback => {
    if (sessionReady) callback('INITIAL_SESSION', null)
    return { data: { subscription: { id: 'test', callback, unsubscribe: vi.fn() } } }
  })
  return render(<App client={client} />)
}

function navigate(hash: string) {
  act(() => { window.location.hash = hash; window.dispatchEvent(new Event('hashchange')) })
}

it('loads the public catalog while authentication is still initializing', async () => {
  start(async () => Response.json(events), '#/', false)
  expect(await screen.findByRole('link', { name: /Workshop làm gốm/ })).toBeDefined()
})

it('opens the public catalog with three event types, a price and an image fallback', async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json(events))
  const view = start(fetcher)
  expect(await screen.findByRole('heading', { name: 'Sự kiện sắp tới' })).toBeDefined()
  const workshop = await screen.findByRole('link', { name: /Workshop làm gốm/ })
  expect(workshop.getAttribute('href')).toBe('#/events/workshop')
  expect(screen.getByRole('link', { name: /Đêm nhạc Ánh Dương/ })).toBeDefined()
  const talk = screen.getByRole('link', { name: /Hội thảo Thiết kế đô thị/ })
  expect(talk.textContent).not.toContain('Từ')
  expect(workshop.textContent).toContain('150.000')
  expect(screen.getByRole('region', { name: 'Lịch sự kiện' }).textContent).toContain('150.000')
  const image = workshop.querySelector('img')!
  fireEvent.error(image)
  expect(workshop.querySelector('img')).toBeNull()
  expect(view.container.textContent).not.toContain('Tranh ghế')
  expect(new Headers(fetcher.mock.calls[0][1]?.headers).has('Authorization')).toBe(false)
  expect(fetcher.mock.calls[0][0]).toBe('/api/v1/catalog/events')
})

it('changes sessions and clears the seat selected for the previous session', async () => {
  start(async (url, init) => {
    expect(new Headers(init?.headers).has('Authorization')).toBe(false)
    const path = String(url)
    if (path === '/api/v1/catalog/events/workshop') return Response.json({...events[0], sessions })
    const sessionId = path.includes('/early/') ? 'early' : 'late'
    return Response.json({ sessionId, saleStatus: 'OPEN', serverNow: '2027-01-20T11:00:00Z',
      seats: [{ seatId: sessionId + '-a01', seatNumber: 'A01', price: sessionId === 'early' ? '150000.00' : '210000.00',
        currency: 'VND', status: 'AVAILABLE' }] })
  }, '#/events/workshop')
  const early = await screen.findByRole('radio', { name: /19:00/ })
  fireEvent.click(early)
  fireEvent.click(await screen.findByRole('checkbox', { name: /A01.*150\.000/ }))
  fireEvent.click(screen.getByRole('radio', { name: /21:00/ }))
  expect((await screen.findByRole<HTMLInputElement>('checkbox', { name: /A01.*210\.000/ })).checked).toBe(false)
})

it('shows public venue, description and the price for each new timeslot with or without a cover', async () => {
  const first = { ...events[0], imageUrl: '/api/v1/catalog/events/workshop/cover?v=cover-version',
    description: 'Tự làm một chiếc ly', location: 'Quận 3',
    sessions: [{ ...sessions[0], priceVnd: '150000' }, { ...sessions[1], priceVnd: '180000' }] }
  const view = start(async url => {
    if (url === '/api/v1/catalog/events/workshop') return Response.json(first)
    if (url === '/api/v1/catalog/events/talk') return Response.json({
      ...events[2], description: 'Thảo luận về quy hoạch', location: 'Quận 1', sessions
    })
    throw new Error('Unexpected request: ' + url)
  }, '#/events/workshop')
  await screen.findByRole('heading', { name: 'Workshop làm gốm' })
  expect(screen.getByText('Tự làm một chiếc ly')).toBeDefined()
  expect(screen.getByText('Quận 3')).toBeDefined()
  expect(screen.getByRole('radio', { name: /19:00.*150\.000/ })).toBeDefined()
  expect(screen.getByRole('radio', { name: /21:00.*180\.000/ })).toBeDefined()
  expect(view.container.querySelector('img')?.getAttribute('src')).toBe(first.imageUrl)
  navigate('#/events/talk')
  await screen.findByRole('heading', { name: 'Hội thảo Thiết kế đô thị' })
  expect(view.container.querySelector('img')).toBeNull()
  expect(screen.getByText('Quận 1')).toBeDefined()
  expect(screen.getByRole('radio', { name: /19:00/ })).toBeDefined()
})

it('ignores the superseded event response after navigation', async () => {
  let resolveOld!: (data: Response) => void
  start(async url => {
    if (url === '/api/v1/catalog/events/workshop') return new Promise(resolve => { resolveOld = resolve })
    if (url === '/api/v1/catalog/events/talk') return Response.json({...events[2], sessions: [] })
    throw new Error('Unexpected URL')
  }, '#/events/workshop')
  await screen.findByText(/Đang tải sự kiện/)
  navigate('#/events/talk')
  expect(await screen.findByText('Sự kiện này chưa có suất mở bán.')).toBeDefined()
  await act(async () => { resolveOld(Response.json({...events[0], sessions })) })
  expect(screen.queryByRole('radio')).toBeNull()
  expect(screen.getByRole('heading', { name: 'Hội thảo Thiết kế đô thị' })).toBeDefined()
})

it('allows retrying a failed catalog and displays a distinct empty catalog', async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null, {status: 503}))
    .mockResolvedValueOnce(Response.json([]))
  start(fetcher)
  expect(await screen.findByRole('alert')).toBeDefined()
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
  expect(await screen.findByText('Chưa có sự kiện sắp tới.')).toBeDefined()
})
