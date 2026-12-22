import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createClient, type AuthChangeEvent, type Session } from '@supabase/supabase-js'
import { afterEach, expect, it, vi } from 'vitest'
import { App } from '../auth/App'
import './OrganizerArea'

const editor = '/organizer/events/mai-event'
const stats = editor + '/stats'
const event = {
  id: 'mai-event', name: 'Workshop làm gốm', state: 'PUBLISHED', description: 'Tự làm cốc gốm',
  location: 'Quận 3', slots: [], coverVersion: null,
}
const snapshot = {
  asOf: '2027-01-20T10:30:02Z',
  sessions: [
    { sessionId: 'early', startsAt: '2027-01-20T12:00:00Z', available: 19, held: 1, sold: 0 },
    { sessionId: 'late', startsAt: '2027-01-20T14:00:00Z', available: 12, held: 0, sold: 0 },
  ],
}
let clientCount = 0

afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
})

function session(id: string): Session {
  return {
    access_token: id, refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600,
    user: { id, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' },
  }
}

function start(handler: (init: RequestInit) => Response | Promise<Response>,
               path = stats, detail = event) {
  window.history.replaceState(null, '', '/#' + path)
  const client = createClient('https://stats.example.test', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false,
      storageKey: 'stats-test-' + ++clientCount },
  })
  let emit!: (event: AuthChangeEvent, session: Session | null) => void
  vi.spyOn(client.auth, 'onAuthStateChange').mockImplementation(callback => {
    emit = callback
    callback('INITIAL_SESSION', session('mai'))
    return { data: { subscription: { id: 'test', callback, unsubscribe: vi.fn() } } }
  })
  vi.spyOn(client.auth, 'signOut').mockImplementation(async () => {
    emit('SIGNED_OUT', null)
    return { error: null }
  })
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    if (url === '/api/v1/me/capabilities') return Response.json({ canOrganize: true })
    if (url === '/api/v1/catalog/events') return Response.json([])
    if (url === '/api/v1' + editor) return Response.json(detail)
    if (url === '/api/v1' + stats) return handler(init)
    throw new Error('Unexpected request: ' + url)
  }))
  render(<App client={client} />)
  return { switchTo: (user: string) => emit('SIGNED_IN', session(user)) }
}

function go(path: string) {
  act(() => {
    window.history.pushState(null, '', '/#' + path)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
}

it('links from a published event and lists the counts in order using Vietnam time', async () => {
  const load = vi.fn(() => Response.json(snapshot))
  start(load, editor)
  const link = await screen.findByRole('link', { name: 'Thống kê ghế' })
  expect(link.getAttribute('href')).toBe('#' + stats)
  expect(screen.getByRole('link', { name: 'Check-in' }).getAttribute('href')).toBe('#' + editor + '/check-in')
  go(stats)

  const table = await screen.findByRole('table', { name: 'Số ghế theo suất' })
  expect(within(table).getAllByRole('columnheader').map(cell => cell.textContent))
    .toEqual(['Suất', 'Còn trống', 'Đang giữ', 'Đã bán'])
  expect(within(table).getAllByRole('rowheader').map(cell => cell.textContent)).toEqual([
    expect.stringContaining('19:00'), expect.stringContaining('21:00'),
  ])
  expect(within(table).getAllByRole('cell').map(cell => cell.textContent)).toEqual(['19', '1', '0', '12', '0', '0'])
  expect(screen.getByText(/Đọc lúc/).querySelector('time')?.dateTime).toBe(snapshot.asOf)
  expect(load.mock.calls).toHaveLength(1)
  go(editor)
  await screen.findByRole('link', { name: 'Thống kê ghế' })
  go(stats)
  await screen.findByRole('table')
  expect(load.mock.calls).toHaveLength(2)
})

it('offers statistics only after publishing and handles draft deep links', async () => {
  start(() => new Response(null, { status: 409 }), editor, { ...event, state: 'DRAFT' })
  await screen.findByRole('button', { name: 'Xuất bản' })
  expect(screen.queryByRole('link', { name: 'Thống kê ghế' })).toBeNull()
  go(stats)
  expect((await screen.findByRole('alert')).textContent).toMatch(/sau khi xuất bản/)
  expect(screen.queryByRole('table')).toBeNull()
})

it('refreshes the snapshot, clears it on a load failure and allows a retry', async () => {
  const load = vi.fn()
    .mockReturnValueOnce(Response.json(snapshot))
    .mockReturnValueOnce(new Response(null, { status: 503 }))
    .mockReturnValueOnce(Response.json({
      ...snapshot, asOf: '2027-01-20T10:31:02Z',
      sessions: [{ ...snapshot.sessions[0], held: 0, sold: 1 }, snapshot.sessions[1]],
    }))
  start(load)
  await screen.findByRole('table')
  fireEvent.click(screen.getByRole('button', { name: 'Làm mới' }))
  expect((await screen.findByRole('alert')).textContent).toMatch(/Không thể tải thống kê/)
  expect(screen.queryByRole('table')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
  const table = await screen.findByRole('table')
  expect(within(table).getAllByRole('cell').map(cell => cell.textContent)).toEqual(['19', '0', '1', '12', '0', '0'])
  expect(screen.getByText(/Đọc lúc/).querySelector('time')?.dateTime).toBe('2027-01-20T10:31:02Z')
})

it('returns to sign-in if the stats endpoint rejects an expired session', async () => {
  start(() => new Response(null, { status: 401 }))
  await screen.findByRole('heading', { name: 'Đăng nhập' })
  expect(screen.getByText(/Phiên đăng nhập đã hết hạn/)).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()
})

it('discards data and a delayed refresh from Mai when An takes over the same URL', async () => {
  let delayedSignal: AbortSignal | undefined
  let finishMaiRead: (() => void) | undefined
  let deferRefresh = false
  const { switchTo } = start(init => {
    if (new Headers(init.headers).get('Authorization') === 'Bearer an') return new Response(null, { status: 404 })
    if (!deferRefresh) return Response.json(snapshot)
    delayedSignal = init.signal ?? undefined
    return new Promise<Response>(resolve => {
      finishMaiRead = () => resolve(Response.json(snapshot))
    })
  })
  await screen.findByRole('table')
  deferRefresh = true
  fireEvent.click(screen.getByRole('button', { name: 'Làm mới' }))
  await waitFor(() => expect(finishMaiRead).toBeDefined())
  await act(async () => switchTo('an'))
  expect((await screen.findByRole('alert')).textContent).toBe('Không tìm thấy sự kiện này.')
  expect(delayedSignal?.aborted).toBe(true)
  await act(async () => finishMaiRead?.())
  expect(screen.queryByRole('table')).toBeNull()
})
