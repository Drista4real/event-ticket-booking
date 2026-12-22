import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createClient, type AuthChangeEvent, type Session } from '@supabase/supabase-js'
import { afterEach, expect, it, vi } from 'vitest'
import { App } from '../auth/App'

const maiEvent = '6ac57c04-1717-4570-9451-fa21838ee0dd'
const anEvent = '6ac57c04-1717-4570-9451-fa21838ee0ee'
const workshop = 'Workshop in tranh nổi'
const list = '/api/v1/admin/events'
const detail = list + '/' + maiEvent
const detailHash = '#/admin/events/' + maiEvent
const mai = { eventId: maiEvent, name: workshop, organizer: { subject: 'mai-id', displayName: 'Mai' }, saleStatus: 'OPEN' }
const an = { ...mai, eventId: anEvent, organizer: { subject: 'an-id', displayName: null } }

const stats = (expired = false) => ({ ...mai, stop: null, revision: 0, history: [], asOf: '2027-01-20T11:40:00Z', sessions: [
  { sessionId: 'early', startsAt: '2027-01-20T12:00:00Z', saleStatus: 'OPEN', eligibleIfReopened: true,
    available: expired ? 19 : 18, held: expired ? 0 : 1, sold: 1 },
  { sessionId: 'late', startsAt: '2027-01-20T14:00:00Z', saleStatus: 'CLOSED', eligibleIfReopened: false,
    available: 12, held: 0, sold: 0 },
] })
let clientCount = 0
afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
})

function sessionFor(id: string): Session {
  return {
    access_token: id, refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600,
    user: { id, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' }
  }
}

function start(user: string | null, href: string,
               handler: (path: string, token: string | null, init: RequestInit) => Response | Promise<Response>) {
  window.history.replaceState(null, '', '/' + href)
  const client = createClient('https://admin.example.test', 'test-public-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false,
      storageKey: 'admin-test-' + ++clientCount }
  })
  let emit!: (event: AuthChangeEvent, session: Session | null) => void
  vi.spyOn(client.auth, 'onAuthStateChange').mockImplementation(callback => {
    emit = callback
    callback('INITIAL_SESSION', user ? sessionFor(user) : null)
    return { data: { subscription: { id: 'test', callback, unsubscribe: vi.fn() } } }
  })
  vi.spyOn(client.auth, 'signInWithPassword').mockImplementation(async () => {
    const session = sessionFor('admin')
    emit('SIGNED_IN', session)
    return { data: { session, user: session.user }, error: null }
  })
  vi.spyOn(client.auth, 'signOut').mockImplementation(async () => {
    emit('SIGNED_OUT', null)
    return { error: null }
  })
  const fetcher = vi.fn(async (path: string, init: RequestInit = {}) => {
    const token = new Headers(init.headers).get('Authorization')
    if (path === '/api/v1/me/avatar') return new Response(null, { status: 204 })
    if (path === '/api/v1/me/capabilities') {
      return Response.json({ canAdmin: token === 'Bearer admin', canOrganize: token === 'Bearer mai' })
    }
    if (path === '/api/v1/catalog/events') return Response.json([])
    return handler(path, token, init)
  })
  vi.stubGlobal('fetch', fetcher)
  render(<App client={client} />)
  return { fetcher, switchTo: (id: string) => emit('SIGNED_IN', sessionFor(id)) }
}

function go(href: string) {
  act(() => {
    window.history.pushState(null, '', '/' + href)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
}

it('signs in from an old admin link and loads the requested event', async () => {
  const { fetcher } = start(null, detailHash, (path, token) => {
    expect(path).toBe(detail)
    expect(token).toBe('Bearer admin')
    return Response.json(stats())
  })
  await screen.findByRole('heading', { name: 'Đăng nhập' })
  expect(fetcher.mock.calls.some(([path]) => path.startsWith(list))).toBe(false)
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'admin@example.test' } })
  fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'test-password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }))

  expect(await screen.findByRole('heading', { name: workshop })).toBeDefined()
  expect(window.location.hash).toBe(detailHash)
  expect(screen.getByRole('code').textContent).toBe(maiEvent)
  expect((await screen.findByRole('link', { name: 'Quản trị sự kiện' })).getAttribute('href')).toBe('#/admin')
})

it('shows the migrated stop and the new reopen in order after signing in from the same link', async () => {
  const history = [
    { eventId: maiEvent, revision: 1, kind: 'STOP', adminSubject: 'former-admin',
      decidedAt: '2027-01-20T11:20:00Z', reason: 'Chờ xác nhận địa điểm' },
    { eventId: maiEvent, revision: 2, kind: 'REOPEN', adminSubject: 'second-admin',
      decidedAt: '2027-01-20T11:30:00Z', reason: 'Địa điểm đã sẵn sàng' },
  ]
  const { switchTo } = start(null, detailHash, (path, token) => {
    expect(path).toBe(detail)
    expect(token).toBe('Bearer admin')
    return Response.json({ ...stats(), revision: 2, history })
  })
  await screen.findByRole('heading', { name: 'Đăng nhập' })
  act(() => switchTo('admin'))
  await screen.findByRole('heading', { name: 'Lịch sử bán vé' })
  const rows = within(screen.getByRole('list', { name: 'Lịch sử bán vé' })).getAllByRole('listitem')
  expect(rows).toHaveLength(2)
  expect(within(rows[0]).getByText('Ngừng bán')).toBeDefined()
  expect(within(rows[1]).getByText('Mở bán lại')).toBeDefined()
  for (const [index, row] of rows.entries()) {
    expect(within(row).getByText(history[index].adminSubject)).toBeDefined()
    expect(within(row).getByText(history[index].reason)).toBeDefined()
    expect(row.querySelector('time')?.dateTime).toBe(history[index].decidedAt)
  }
  expect(within(rows[0]).getByText(/18:20/)).toBeDefined()
  expect(within(rows[1]).getByText(/18:30/)).toBeDefined()

  act(() => switchTo('lan'))
  await waitFor(() => expect(screen.queryByText(history[0].reason)).toBeNull())
  expect(screen.queryByRole('list', { name: 'Lịch sử bán vé' })).toBeNull()
})

it('finds both same-name events, then only the exact code and refreshes per-session counts', async () => {
  let expired = false
  start('admin', '#/admin', (path) => {
    const url = new URL(path, 'http://localhost')
    if (path === detail) return Response.json(stats(expired))
    expect(url.pathname).toBe(list)
    const query = url.searchParams.get('q')
    return Response.json(!query || query === workshop ? [mai, an] : query === maiEvent ? [mai] : [])
  })
  const input = await screen.findByRole('searchbox', { name: 'Tên hoặc mã sự kiện' })
  const search = screen.getByRole('button', { name: 'Tìm kiếm' })
  fireEvent.change(input, { target: { value: workshop } })
  fireEvent.click(search)
  await waitFor(() => expect(screen.getAllByRole('link', { name: workshop })).toHaveLength(2))
  expect(screen.getByText(maiEvent)).toBeDefined()
  expect(screen.getByText(anEvent)).toBeDefined()
  expect(screen.getByText('an-id')).toBeDefined()

  fireEvent.change(input, { target: { value: 'mã lạ & #1' } })
  fireEvent.click(search)
  await screen.findByText('Không tìm thấy sự kiện.')
  fireEvent.change(input, { target: { value: ' ' + maiEvent + ' ' } })
  fireEvent.click(search)
  const result = await screen.findByRole('link', { name: workshop })
  expect(result.getAttribute('href')).toBe(detailHash)
  expect(screen.queryByText(anEvent)).toBeNull()
  go(detailHash)

  const table = await screen.findByRole('table', { name: 'Số ghế theo suất' })
  expect(within(table).getByRole('columnheader', { name: 'Đang giữ' })).toBeDefined()
  const early = () => within(screen.getByRole('row', { name: /19:00/ })).getAllByRole('cell').map(cell => cell.textContent)
  const late = () => within(screen.getByRole('row', { name: /21:00/ })).getAllByRole('cell').map(cell => cell.textContent)
  expect(early()).toEqual(['Đang mở bán', '18', '1', '1'])
  expect(late()).toEqual(['Đã đóng bán', '12', '0', '0'])
  expired = true
  fireEvent.click(screen.getByRole('button', { name: 'Làm mới' }))
  await waitFor(() => expect(early()).toEqual(['Đang mở bán', '19', '0', '1']))
  expect(late()).toEqual(['Đã đóng bán', '12', '0', '0'])
})

it('discards an admin response when Lan takes over the browser and presses Back', async () => {
  let finishRead: (() => void) | undefined
  let signal: AbortSignal | null | undefined
  const { switchTo } = start('admin', detailHash, (path, token, init) => {
    if (path === detail && token === 'Bearer admin') {
      signal = init.signal
      return new Promise(resolve => { finishRead = () => resolve(Response.json(stats())) })
    }
    return new Response(null, { status: 403 })
  })
  await waitFor(() => expect(finishRead).toBeDefined())
  await act(async () => switchTo('lan'))
  await screen.findByText('Tài khoản này chưa có quyền quản trị sự kiện.')
  expect(signal?.aborted).toBe(true)
  await act(async () => finishRead?.())
  expect(screen.queryByText(workshop)).toBeNull()
  expect(screen.queryByRole('link', { name: 'Quản trị sự kiện' })).toBeNull()
  go('#/')
  act(() => window.history.back())
  await screen.findByText('Tài khoản này chưa có quyền quản trị sự kiện.')
  expect(screen.queryByRole('table')).toBeNull()

  go('#/')
  await act(async () => switchTo('mai'))
  expect(await screen.findByRole('link', { name: 'Sự kiện của tôi' })).toBeDefined()
  expect(screen.queryByRole('link', { name: 'Quản trị sự kiện' })).toBeNull()
})

it('shows a retryable network failure, a missing event and then an expired session', async () => {
  let attempt = 0
  const { fetcher } = start('admin', detailHash, (path) => {
    expect(path).toBe(detail)
    return new Response(null, { status: [503, 404, 401][attempt++] })
  })
  await screen.findByText('Không tải được dữ liệu quản trị.')
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
  await screen.findByText('Không tìm thấy sự kiện này.')
  go('#/')
  go(detailHash)
  await screen.findByRole('heading', { name: 'Đăng nhập' })
  expect(screen.getByText(/Phiên đăng nhập đã hết hạn/)).toBeDefined()
  expect(fetcher.mock.calls.filter(([path]) => path === detail)).toHaveLength(3)
})

it('validates the cover file and refuses to overwrite a more recent change', async () => {
  const saved = { imageUrl: '/old.png', version: null }
  const write = vi.fn()
  start('admin', detailHash, (path, token, init) => {
    if (path === detail) return Response.json({ ...stats(), cover: saved })
    write(path, token, new Headers(init.headers).get('If-Match'), init.method)
    return new Response(null, { status: 412 })
  })
  const picker = await screen.findByLabelText('Chọn ảnh bìa')
  const select = (file: File) => fireEvent.change(picker, { target: { files: [file] } })
  select(new File(['x'], 'bad.gif', { type: 'image/gif' }))
  expect(screen.getByRole('alert').textContent).toMatch(/JPEG/)
  select(new File([new Uint8Array(2097153)], 'large.png', { type: 'image/png' }))
  expect(screen.getByRole('alert').textContent).toMatch(/2 MiB/)
  expect(write).not.toHaveBeenCalled()
  const revoke = vi.fn()
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL() { return 'blob:preview' }
    static revokeObjectURL = revoke
  })
  select(new File(['image'], 'photo.png', { type: 'image/png' }))
  fireEvent.click(screen.getByRole('button', { name: 'Lưu ảnh' }))
  expect((await screen.findByRole('alert')).textContent).toMatch(/Ảnh đã thay đổi/)
  expect(write).toHaveBeenCalledWith(detail + '/cover', 'Bearer admin', '"none"', 'PUT')
  expect(screen.getByAltText('Ảnh bìa đã lưu').getAttribute('src')).toBe('/old.png')
  await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:preview'))
})
