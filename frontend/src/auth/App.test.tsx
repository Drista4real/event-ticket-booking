import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AuthError, createClient, type AuthChangeEvent, type Session } from '@supabase/supabase-js'
import { afterEach, expect, it, vi } from 'vitest'
import { App } from './App'

afterEach(() => { cleanup(); window.history.replaceState(null, '', '/'); vi.unstubAllGlobals() })

function sessionFor(id: string): Session {
  return { access_token: id, refresh_token: 'refresh', token_type: 'bearer', expires_in: 3600,
    user: { id, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } }
}

const startsAt = '2027-01-20T12:00:00Z'
const serverNow = '2027-01-20T11:05:00Z'
const detail = {eventId: 'show', name: 'Workshop làm gốm', imageUrl: null, priceFrom: '150000.00', nextStartsAt: startsAt,
  sessions: [{sessionId: 'early', startsAt}, {sessionId: 'late', startsAt: '2027-01-20T14:00:00Z'}]}

function startGuest(initial: Session | null = null, hash = '#/events/show',
  readOrder?: (url: string, init: RequestInit) => Promise<Response>) {
  window.history.replaceState(null, '', '/' + hash)
  const client = createClient('https://guest.example.test', 'test-public-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  })
  const lan = sessionFor('lan')
  let authenticated = Boolean(initial)
  let emit!: (event: AuthChangeEvent, value: Session | null) => void
  vi.spyOn(client.auth, 'onAuthStateChange').mockImplementation(callback => {
    emit = callback
    callback('INITIAL_SESSION', initial)
    return { data: { subscription: { id: 'test', callback, unsubscribe: vi.fn() } } }
  })
  const signIn = vi.spyOn(client.auth, 'signInWithPassword').mockImplementation(async () => {
    authenticated = true
    emit('SIGNED_IN', lan)
    return {data: {user: lan.user, session: lan}, error: null}
  })
  vi.spyOn(client.auth, 'signOut').mockImplementation(async () => {
    authenticated = false
    emit('SIGNED_OUT', null)
    return {error: null}
  })
  const requests: { seatId: string; expectedPrice: string }[] = []
  const state = { price: '150000.00', available: true, rejectHold: false }
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (readOrder && url.startsWith('/api/v1/bookings') && init) return readOrder(url, init)
    if (url === '/api/v1/catalog/events') return Response.json([detail])
    if (url === '/api/v1/catalog/events/show') return Response.json(detail)
    if (url.endsWith('/early/seats')) return Response.json({ sessionId: 'early', serverNow, saleStatus: 'OPEN',
      seats: [
        {seatId: 's1', seatNumber: 'A01', status: state.available ? 'AVAILABLE' : 'HELD',
          currency: 'VND', price: state.price},
        {seatId: 's2', seatNumber: 'A02', status: 'AVAILABLE', currency: 'VND', price: '150000.00'}
      ] })
    if (url.endsWith('/holds')) {
      expect(authenticated).toBe(true)
      requests.push(JSON.parse(String(init?.body)))
      if (state.rejectHold) return new Response(null, {status: 401})
      return Response.json({code: 'SEAT_HELD'}, {status: 409})
    }
    throw Error('Unexpected request: ' + url)
  })
  render(<App client={client} />)
  return {state, requests, signIn, switchTo: (id: string) => emit('SIGNED_IN', sessionFor(id))}
}

async function chooseA01() {
  fireEvent.click(await screen.findByRole('radio', {name:/19:00/}))
  fireEvent.click(await screen.findByRole('checkbox', {name:/A01/}))
  fireEvent.click(screen.getByRole('button', {name:'Giữ ghế'}))
}

function fillSignIn() {
  fireEvent.change(screen.getByLabelText('Email'), {target: {value: 'lan@example.test'}})
  fireEvent.change(screen.getByLabelText('Mật khẩu'), {target: {value: 'test-password'}})
  fireEvent.click(screen.getByRole('button', {name:'Đăng nhập'}))
}

it('cancels login and returns to the same seat without creating an order', async () => {
  const {requests, signIn} = startGuest()
  await chooseA01()
  expect(await screen.findByRole('heading', {name:'Đăng nhập để giữ ghế'})).toBeDefined()
  expect(screen.getByText('Workshop làm gốm')).toBeDefined()
  expect(screen.getByText('A01')).toBeDefined()
  expect(screen.getByText(/19:00/)).toBeDefined()
  fireEvent.click(screen.getByRole('link', {name:'Quay lại chọn ghế'}))
  expect((await screen.findByRole<HTMLInputElement>('radio', {name:/19:00/})).checked).toBe(true)
  expect((await screen.findByRole<HTMLInputElement>('checkbox', {name:/A01/})).checked).toBe(true)
  expect(signIn).not.toHaveBeenCalled()
  expect(requests).toEqual([])
})

it('rechecks the price after login and only sends a hold when the customer confirms it', async () => {
  const {state, requests} = startGuest()
  await chooseA01()
  await screen.findByRole('heading', {name:'Đăng nhập để giữ ghế'})
  state.price = '215000.50'
  fillSignIn()
  expect((await screen.findByRole<HTMLInputElement>('radio', {name:/19:00/})).checked).toBe(true)
  expect((await screen.findByRole<HTMLInputElement>('checkbox', {name:/A01.*215\.000,50/})).checked).toBe(true)
  expect(screen.getByRole('alert').textContent).toMatch(/Giá ghế A01 đã thay đổi/)
  expect(requests).toEqual([])
  fireEvent.click(screen.getByRole('button', {name:'Giữ ghế'}))
  await waitFor(() => expect(requests).toEqual([{seatId: 's1', expectedPrice: '215000.50'}]))
})

it('returns to the same session and offers another seat when A01 is taken during login', async () => {
  const {state, requests} = startGuest()
  await chooseA01()
  await screen.findByRole('heading', {name:'Đăng nhập để giữ ghế'})
  state.available = false
  fillSignIn()
  expect((await screen.findByRole<HTMLInputElement>('radio', {name:/19:00/})).checked).toBe(true)
  expect((await screen.findByRole<HTMLInputElement>('checkbox', {name:/A01/})).disabled).toBe(true)
  expect(screen.getByRole('alert').textContent).toMatch(/A01 vừa được người khác giữ/)
  expect(requests).toEqual([])
  fireEvent.click(screen.getByRole('checkbox', {name:/A02/}))
  fireEvent.click(screen.getByRole('button', {name:'Giữ ghế'}))
  await waitFor(() => expect(requests).toEqual([{seatId: 's2', expectedPrice: '150000.00'}]))
})

it('keeps the selected seat after a rejected hold token but requires a new confirmation', async () => {
  const {state, requests} = startGuest(sessionFor('lan'))
  state.rejectHold = true
  await chooseA01()
  expect(await screen.findByRole('heading', {name:'Đăng nhập để giữ ghế'})).toBeDefined()
  expect(screen.getByText(/Phiên đăng nhập đã hết hạn/)).toBeDefined()
  state.rejectHold = false
  fillSignIn()
  expect((await screen.findByRole<HTMLInputElement>('checkbox', {name:/A01/})).checked).toBe(true)
  expect(requests).toEqual([{seatId: 's1', expectedPrice: '150000.00'}])
})

it('has one accessible login form with autofill, a password toggle and recoverable errors', async () => {
  const {signIn} = startGuest(null, '#/')
  const enter = await screen.findByRole('link', {name:'Đăng nhập'})
  fireEvent.click(enter)
  await screen.findByRole('heading', {name:'Đăng nhập'})
  const email = screen.getByLabelText<HTMLInputElement>('Email')
  const password = screen.getByLabelText<HTMLInputElement>('Mật khẩu', {exact:true})
  expect(email.autocomplete).toBe('username')
  expect(password.autocomplete).toBe('current-password')
  expect(password.type).toBe('password')
  const toggle = screen.getByRole('button', {name:'Hiện mật khẩu'})
  fireEvent.click(toggle)
  expect(password.type).toBe('text')
  fireEvent.click(toggle)
  expect(password.type).toBe('password')

  let rejectCredentials!: () => void
  signIn.mockImplementationOnce(() => new Promise(resolve => {
    rejectCredentials = () => resolve({data: {user: null, session: null}, error: new AuthError('Invalid', 400)})
  }))
  fillSignIn()
  const submitting = screen.getByRole<HTMLButtonElement>('button', {name:'Đang đăng nhập…'})
  expect(submitting.disabled).toBe(true)
  fireEvent.submit(email.form!)
  expect(signIn).toHaveBeenCalledTimes(1)
  await act(async () => rejectCredentials())
  expect((await screen.findByRole('alert')).textContent).toMatch(/Email hoặc mật khẩu chưa đúng/)
  expect(email.value).toBe('lan@example.test')

  signIn.mockRejectedValueOnce(new Error('Network unavailable'))
  fireEvent.click(screen.getByRole('button', {name:'Đăng nhập'}))
  expect((await screen.findByRole('alert')).textContent).toMatch(/Không thể kết nối/)
  expect(email.value).toBe('lan@example.test')
  fireEvent.click(screen.getByRole('button', {name:'Đăng nhập'}))
  expect(await screen.findByRole('heading', {name:'Sự kiện sắp tới'})).toBeDefined()
  expect(await screen.findByRole('link', { name: 'Tài khoản của tôi' })).toBeDefined()
  expect(screen.queryByRole('button', { name: 'Đăng xuất' })).toBeNull()
})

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

it('discards a payment summary that arrives after the account changes on the same order URL', async () => {
  let signal: AbortSignal | null | undefined
  let finishSummary: (() => void) | undefined
  const expiresAt = '2027-01-20T11:08:00Z'
  const {switchTo} = startGuest(sessionFor('lan'), '#/bookings/lan-order', async (url, init) => {
    const token = new Headers(init.headers).get('Authorization')
    if (token === 'Bearer minh') return new Response(null, {status: 404})
    if (url.endsWith('/payment-summary')) {
      signal = init.signal
      return new Promise(resolve => {
        finishSummary = () => resolve(Response.json({bookingId:'lan-order', bookingStatus:'CONFIRMED', expiresAt,
          attempts:[{attemptId:'lan-payment', status:'SUCCESS'}], reviews:[],
          tickets:[{ticketId:'lan-private-ticket', seatNumber:'A01'}], canRetry:false}))
      })
    }
    return Response.json({bookingId:'lan-order', eventName:'Sự kiện của Lan', startsAt, seatNumber:'A01',
      bookedPrice:'150000', currency:'VND', status:'CONFIRMED', expiresAt, serverNow})
  })
  await waitFor(() => expect(finishSummary).toBeDefined())
  await act(async () => switchTo('minh'))
  await screen.findByText('Không tìm thấy đơn giữ ghế.')
  expect(signal?.aborted).toBe(true)
  await act(async () => finishSummary?.())
  expect(screen.queryByText('Sự kiện của Lan')).toBeNull()
  expect(screen.queryByText('lan-payment')).toBeNull()
  expect(screen.queryByText('lan-private-ticket')).toBeNull()
})

it('restores every selected seat after sign in and asks the buyer to confirm the group', async () => {
  const {requests} = startGuest()
  fireEvent.click(await screen.findByRole('radio', {name:/19:00/}))
  const seats = await screen.findAllByRole('checkbox', {name:/A0/})
  seats.forEach(seat => fireEvent.click(seat))
  fireEvent.click(screen.getByRole('button', {name:'Giữ ghế'}))
  await screen.findByRole('heading', {name:'Đăng nhập để giữ ghế'})
  expect(screen.getByText('A01, A02')).toBeDefined()
  fillSignIn()
  expect(await screen.findAllByRole('checkbox', {checked: true})).toHaveLength(2)
  expect(requests).toEqual([])
})
