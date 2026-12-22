import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createClient, type AuthChangeEvent, type Session } from '@supabase/supabase-js'
import { afterEach, expect, it, vi } from 'vitest'
import { App } from '../auth/App'
// Load the real lazy account module before timing the sign-out interaction on a busy test runner.
import '../account/Account'

const listHref = '#/organizer/events'
const draftHref = listHref + '/mai-draft'
const api = '/api/v1/organizer/events'
const draft = { id: 'mai-draft', name: 'Workshop làm gốm', state: 'DRAFT', description: null, location: null }
let clientCount = 0

afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
})

function sessionFor(id: string, token = id): Session {
  return { access_token: token, refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600,
    user: { id, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' } }
}

function start(initial: Session | null, handler: (url: string, init: RequestInit) => Response | Promise<Response>,
               hash = '#/') {
  window.history.replaceState(null, '', '/' + hash)
  const client = createClient('https://organizer.example.test', 'test-public-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false,
      storageKey: 'organizer-session-test-' + ++clientCount }
  })
  let emit!: (event: AuthChangeEvent, session: Session | null) => void
  vi.spyOn(client.auth, 'onAuthStateChange').mockImplementation(callback => {
    emit = callback
    callback('INITIAL_SESSION', initial)
    return { data: { subscription: { id: 'test', callback, unsubscribe: vi.fn() } } }
  })
  vi.spyOn(client.auth, 'signOut').mockImplementation(async () => {
    emit('SIGNED_OUT', null)
    return { error: null }
  })
  vi.spyOn(client.auth, 'signInWithPassword').mockImplementation(async () => {
    const session = sessionFor('mai', 'mai-new-session')
    emit('SIGNED_IN', session)
    return { data: { session, user: session.user }, error: null }
  })
  const fetcher = vi.fn(async (url: string, init: RequestInit = {}) => {
    const bearer = new Headers(init.headers).get('Authorization')
    if (url === '/api/v1/me/avatar') return new Response(null, { status: 204 })
    if (url === '/api/v1/me/capabilities') {
      return Response.json({ canOrganize: ['Bearer mai', 'Bearer mai-new-session', 'Bearer an'].includes(bearer ?? '') })
    }
    if (url === '/api/v1/catalog/events') return Response.json([])
    return handler(url, init)
  })
  vi.stubGlobal('fetch', fetcher)
  render(<App client={client} />)
  return { fetcher, switchTo: (user: string) => emit('SIGNED_IN', sessionFor(user)) }
}

function go(hash: string) {
  act(() => {
    window.history.pushState(null, '', '/' + hash)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
}

it('offers the organizer link only to a provisioned account and refuses a customer deep link', async () => {
  const { switchTo } = start(sessionFor('lan'), (url) => {
    if (url === api + '/mai-draft') return new Response(null, { status: 403 })
    throw new Error('Unexpected request: ' + url)
  })
  await screen.findByRole('heading', { name: 'Sự kiện sắp tới' })
  expect(screen.queryByRole('link', { name: 'Sự kiện của tôi' })).toBeNull()

  go(draftHref)
  expect((await screen.findByRole('alert')).textContent).toMatch(/quyền tổ chức/)
  go('#/')
  await act(async () => switchTo('mai'))
  expect((await screen.findByRole('link', { name: 'Sự kiện của tôi' })).getAttribute('href')).toBe(listHref)
  await act(async () => switchTo('lan'))
  expect(screen.queryByRole('link', { name: 'Sự kiện của tôi' })).toBeNull()
})

it('creates a draft with only a name, then saves and reopens it in a new session', async () => {
  vi.stubGlobal('scrollTo', vi.fn())
  let saved: { id: string, state: string, name: string, description: string | null, location: string | null } | undefined
  start(sessionFor('mai'), (url, init) => {
    const token = new Headers(init.headers).get('Authorization')
    if (url === '/api/v1/bookings') return Response.json([])
    if (url === api && init.method === 'POST' && token === 'Bearer mai') {
      expect(JSON.parse(String(init.body))).toEqual({ name: 'Workshop làm gốm' })
      saved = draft
      return Response.json(saved, { status: 201 })
    }
    if (url === api && token === 'Bearer mai') return Response.json(saved ? [saved] : [])
    if (url === api + '/mai-draft' && init.method === 'PATCH' && token === 'Bearer mai') {
      expect(JSON.parse(String(init.body))).toEqual({ name: 'Workshop làm gốm',
        description: 'Tự làm một chiếc ly', location: 'Quận 3' })
      saved = { ...draft, description: 'Tự làm một chiếc ly', location: 'Quận 3' }
      return Response.json(saved)
    }
    if (url === api + '/mai-draft' && saved && (token === 'Bearer mai' || token === 'Bearer mai-new-session')) {
      return Response.json(saved)
    }
    throw new Error('Unexpected request: ' + url)
  })

  go(listHref)
  fireEvent.change(await screen.findByLabelText(/^Tên sự kiện/), { target: { value: '  Workshop làm gốm  ' } })
  fireEvent.click(screen.getByRole('button', { name: 'Tạo bản nháp' }))
  const link = await screen.findByRole('link', { name: 'Workshop làm gốm' })
  expect(link.getAttribute('href')).toBe(draftHref)
  go(draftHref)
  fireEvent.change(await screen.findByLabelText('Mô tả'), { target: { value: 'Tự làm một chiếc ly' } })
  fireEvent.change(screen.getByLabelText('Địa điểm'), { target: { value: 'Quận 3' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }))
  await screen.findByText('Đã lưu bản nháp.')
  fireEvent.click(screen.getByRole('link', { name: 'Tài khoản của tôi' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Đăng xuất' }, { timeout: 3000 }))
  await screen.findByRole('link', { name: 'Đăng nhập' })
  go(draftHref)
  fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'mai@example.test' } })
  fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'test-password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }))
  expect((await screen.findByLabelText<HTMLInputElement>('Địa điểm')).value).toBe('Quận 3')
  expect(screen.getByLabelText<HTMLTextAreaElement>('Mô tả').value).toBe('Tự làm một chiếc ly')
})

it('discards a late draft response for Mai and denies the old link on Back for An', async () => {
  let signal: AbortSignal | null | undefined
  let finishMaisRead: (() => void) | undefined
  const { switchTo } = start(sessionFor('mai'), (url, init) => {
    if (url === api) return Response.json([])
    if (url === api + '/mai-draft') {
      if (new Headers(init.headers).get('Authorization') === 'Bearer mai') {
        signal = init.signal
        return new Promise(resolve => { finishMaisRead = () => resolve(Response.json(draft)) })
      }
      return new Response(null, { status: 404 })
    }
    throw new Error('Unexpected request: ' + url)
  }, draftHref)

  await waitFor(() => expect(finishMaisRead).toBeDefined())
  await act(async () => switchTo('an'))
  await screen.findByText('Không tìm thấy sự kiện này.')
  expect(signal?.aborted).toBe(true)
  await act(async () => finishMaisRead?.())
  expect(screen.queryByText('Workshop làm gốm')).toBeNull()
  go(listHref)
  await screen.findByText('Bạn chưa có sự kiện nào.')
  act(() => window.history.back())
  await screen.findByText('Không tìm thấy sự kiện này.')
  expect(screen.queryByLabelText(/^Tên sự kiện/)).toBeNull()
})

it('keeps draft text after a failed create and does not send a whitespace-only name', async () => {
  const { fetcher } = start(sessionFor('mai'), (url, init) => {
    if (url === api && init.method === 'POST') return new Response(null, { status: 503 })
    if (url === api) return Response.json([])
    throw new Error('Unexpected request: ' + url)
  }, listHref)
  const name = await screen.findByLabelText<HTMLInputElement>(/^Tên sự kiện/)
  const create = screen.getByRole('button', { name: 'Tạo bản nháp' })
  fireEvent.change(name, { target: { value: '   ' } })
  fireEvent.click(create)
  expect((await screen.findByRole('alert')).textContent).toContain('Nhập tên sự kiện')
  expect(name.getAttribute('aria-invalid')).toBe('true')
  expect(fetcher.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(0)

  fireEvent.change(name, { target: { value: 'Bản nháp đang soạn' } })
  fireEvent.click(create)
  expect((await screen.findByRole('alert')).textContent).toContain('Không thể lưu')
  expect(name.value).toBe('Bản nháp đang soạn')
  expect(name.getAttribute('aria-invalid')).toBeNull()
})
