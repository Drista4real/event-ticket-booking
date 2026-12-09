import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { BookingArea } from '../bookings/BookingArea'

const access = { userId: 'lan', token: 'lan-token', onUnauthorized: vi.fn() }
const path = '/api/v1/bookings/order'
const expiresAt = '2027-01-20T11:08:00Z'
const attempt = (id: string, status: string) => ({
  attemptId: id, amount: 150000.50, currency: 'VND', status, expiresAt
})
const ticket = { ticketId: 'ticket-a01', sessionId: 'early', seatId: 'seat-a01', seatNumber: 'A01' }

function setup(initial = 'PENDING_PAYMENT', eventSalesStopped = false) {
  vi.stubEnv('VITE_ENABLE_MOCK_CHECKOUT', 'true')
  window.history.replaceState(null, '', '/#/bookings/order')
  const state = {
    status: initial, attempts: [] as ReturnType<typeof attempt>[], tickets: [] as typeof ticket[],
    reviews: [] as {reference: string, reason: string}[], keys: [] as string[], simulations: [] as string[],
    catalogReads: [] as string[], serverNow: '2027-01-20T11:05:00Z',
    outcome: 'SUCCESS', loseOpen: false, loseSimulation: false, eventSalesStopped,
  }
  const opened = new Map<string, string>()
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url.startsWith('/api/v1/catalog/')) {
      state.catalogReads.push(url)
      return Response.json({code: 'EVENT_SALES_STOPPED'}, {status: 410})
    }
    if (new Headers(init?.headers).get('Authorization') !== 'Bearer lan-token') return new Response(null, {status: 401})
    const order = {
      bookingId: 'order', sessionId: 'early', seatId: 'seat-a01', seatNumber: 'A01',
      eventName: 'Hòa nhạc', startsAt: '2027-01-20T12:00:00Z', bookedPrice: '150000.50',
      currency: 'VND', status: state.status, expiresAt, serverNow: state.serverNow, ticketCount: state.tickets.length,
      eventId: 'show', eventVisibility: 'PUBLIC', eventSalesStopped: state.eventSalesStopped,
    }
    if (url === '/api/v1/bookings') return Response.json([order])
    if (url === path) return Response.json(order)
    if (url === path + '/payment-summary') return Response.json({
      bookingId: 'order', bookingStatus: state.status, expiresAt, attempts: state.attempts, tickets: state.tickets,
      reviewReferences: state.reviews.map(review => review.reference), reviews: state.reviews,
      canRetry: state.status === 'PENDING_PAYMENT' && !state.attempts.some(a => a.status === 'PENDING'),
    })
    if (init?.method !== 'POST') throw Error('Unexpected request')
    if (url === path + '/payments') {
      const key = new Headers(init.headers).get('Idempotency-Key')
      if (!key) return Response.json({code: 'MISSING_KEY'}, {status: 400})
      state.keys.push(key)
      const previous = opened.get(key)
      if (previous) return Response.json(state.attempts.find(a => a.attemptId === previous))
      if (state.attempts.some(a => a.status === 'PENDING')) return new Response(null, {status: 409})
      const created = attempt('attempt-' + (opened.size + 1), 'PENDING')
      opened.set(key, created.attemptId)
      state.attempts.push(created)
      if (state.loseOpen) { state.loseOpen = false; throw Error('response lost') }
      return Response.json(created, {status: 201})
    }
    const target = state.attempts.find(a => url === path + '/payments/' + a.attemptId + '/simulate')
    if (!target) return new Response(null, {status: 404})
    state.simulations.push(target.attemptId)
    target.status = state.outcome
    if (target.status === 'SUCCESS') {
      state.status = 'CONFIRMED'
      state.tickets = [ticket]
    }
    if (state.loseSimulation) { state.loseSimulation = false; throw Error('response lost') }
    return new Response(null, {status: 204})
  })
  return state
}

afterEach(() => { cleanup(); localStorage.clear(); window.history.replaceState(null, '', '/'); vi.unstubAllGlobals(); vi.unstubAllEnvs() })

it('renders the confirmed A01 ticket from the server even when the simulation response is lost', async () => {
  const state = setup()
  state.loseSimulation = true
  const page = render(<BookingArea access={access} onSignIn={vi.fn()} />)
  const checkout = await screen.findByRole('button', {name: 'Thanh toán thử'})
  fireEvent.click(checkout)
  fireEvent.click(checkout)
  await screen.findByText('ticket-a01')
  const outcome = within(screen.getByRole('status', {name: 'Kết quả thanh toán và đơn'}))
  expect(outcome.getByText('Thanh toán thử')).toBeDefined()
  expect(outcome.getByText('Đã thanh toán')).toBeDefined()
  expect(outcome.getByText('Đơn đặt vé')).toBeDefined()
  expect(outcome.getByText('Đã xác nhận')).toBeDefined()
  expect(outcome.getByText('1 vé')).toBeDefined()
  const issued = within(screen.getByRole('region', {name: 'Vé của bạn'}))
  expect(issued.getByRole('heading', {name: 'Hòa nhạc'})).toBeDefined()
  expect(issued.getByText(/19:00/)).toBeDefined()
  expect(issued.getByText('A01')).toBeDefined()
  expect(screen.getByRole('link', {name: 'Xem đơn của tôi'}).getAttribute('href')).toBe('#/bookings')
  expect(screen.queryByRole('timer')).toBeNull()
  expect(state.simulations).toEqual(['attempt-1'])
  page.unmount()
  render(<BookingArea access={access} onSignIn={vi.fn()} />)
  await screen.findByText('ticket-a01')
  expect(state.keys).toHaveLength(1)
})

it('resumes the same opening request after a lost response and blocks another payment while pending', async () => {
  const state = setup()
  state.loseOpen = true
  state.outcome = 'PENDING'
  const page = render(<BookingArea access={access} onSignIn={vi.fn()} />)
  fireEvent.click(await screen.findByRole('button', {name: 'Thanh toán thử'}))
  await screen.findByText('attempt-1')
  page.unmount()
  render(<BookingArea access={access} onSignIn={vi.fn()} />)
  fireEvent.click(await screen.findByRole('button', {name: 'Tiếp tục thanh toán thử'}))
  await screen.findByRole('button', {name: 'Cập nhật kết quả'})
  expect(screen.queryByRole('button', {name: /thanh toán thử|thử thanh toán lại/i})).toBeNull()
  expect(state.keys).toHaveLength(2)
  expect(state.keys[1]).toBe(state.keys[0])
  expect(state.simulations).toEqual(['attempt-1'])
  expect(screen.getByText('0 vé')).toBeDefined()
})

it.each([false, true])('retries a failed payment in the original hold window (event stopped: %s)', async stopped => {
  const state = setup('PENDING_PAYMENT', stopped)
  state.outcome = 'FAILED'
  if (stopped) window.history.replaceState(null, '', '/#/bookings')
  render(<BookingArea access={access} onSignIn={vi.fn()} />)
  if (stopped) fireEvent.click(await screen.findByRole('link', {name: /^Xem đơn · Hòa nhạc/}))
  fireEvent.click(await screen.findByRole('button', {name: 'Thanh toán thử'}))
  const retry = await screen.findByRole('button', {name: 'Thử thanh toán lại'})
  expect(screen.getByText('Thanh toán thất bại')).toBeDefined()
  expect(screen.getByRole('timer').textContent).toBe('03:00')
  state.outcome = 'SUCCESS'
  fireEvent.click(retry)
  await screen.findByText('ticket-a01')
  expect(new Set(state.keys).size).toBe(2)
  expect(state.simulations).toEqual(['attempt-1', 'attempt-2'])
  expect(state.catalogReads).toEqual([])
})

it.each([false, true])('keeps the reference and zero tickets visible after expiry and a late charge (event stopped: %s)', async stopped => {
  const state = setup('EXPIRED', stopped)
  state.serverNow = expiresAt
  state.attempts = [attempt('attempt-late', 'PENDING')]
  render(<BookingArea access={access} onSignIn={vi.fn()} />)
  await screen.findByText('Chưa có kết quả thanh toán')
  expect(screen.getByText('Mã lần thử')).toBeDefined()
  expect(screen.getByText('attempt-late')).toBeDefined()
  expect(screen.getByText('Đơn hết hạn')).toBeDefined()
  expect(screen.getByText('0 vé')).toBeDefined()
  expect(screen.queryByRole('button', {name: /thanh toán thử|thử thanh toán lại/i})).toBeNull()
  expect(screen.queryByRole('region', {name: 'Vé của bạn'})).toBeNull()
  state.attempts[0].status = 'SUCCESS'
  state.reviews = [{reference: 'late-charge', reason: 'HOLD_EXPIRED'}]
  fireEvent.click(screen.getByRole('button', {name: 'Cập nhật kết quả'}))
  await screen.findByText('late-charge')
  expect(screen.getByText('Đang đối soát')).toBeDefined()
  expect(screen.getByText('Đã nhận thanh toán sau giờ giữ ghế')).toBeDefined()
  expect(screen.getByText('Đơn hết hạn')).toBeDefined()
  expect(screen.getByText('0 vé')).toBeDefined()
  expect(screen.queryByRole('region', {name: 'Vé của bạn'})).toBeNull()
  expect(state.keys).toEqual([])
  if (stopped) {
    expect(screen.queryByRole('link', {name: 'Quay lại chọn ghế'})).toBeNull()
    expect(screen.getByRole('link', {name: 'Quay lại chọn sự kiện'}).getAttribute('href')).toBe('#/')
  }
  expect(state.catalogReads).toEqual([])
})

it('shows an older confirmed order even without payment records or an issued ticket', async () => {
  setup('CONFIRMED')
  render(<BookingArea access={access} onSignIn={vi.fn()} />)
  await screen.findByText('Chưa có lần thanh toán')
  expect(screen.getByText('Đã xác nhận')).toBeDefined()
  expect(screen.getByText('0 vé')).toBeDefined()
  expect(screen.getByText('Hòa nhạc')).toBeDefined()
  expect(screen.queryByRole('region', {name: 'Vé của bạn'})).toBeNull()
})

it('offers the original seat route after reopening and keeps a late charge under the expired order', async () => {
  const state = setup('EXPIRED', true)
  state.serverNow = expiresAt
  state.attempts = [attempt('attempt-late', 'PENDING')]
  const previous = render(<BookingArea access={access} onSignIn={vi.fn()} />)
  await screen.findByText('Chưa có kết quả thanh toán')
  expect(screen.getByRole('link', {name: 'Quay lại chọn sự kiện'}).getAttribute('href')).toBe('#/')
  previous.unmount()

  state.eventSalesStopped = false
  state.attempts[0].status = 'SUCCESS'
  state.reviews = [{reference: 'late-after-reopen', reason: 'HOLD_EXPIRED'}]
  render(<BookingArea access={access} onSignIn={vi.fn()} />)
  await screen.findByText('late-after-reopen')
  expect(screen.getByText('attempt-late')).toBeDefined()
  expect(screen.getByText('Đơn hết hạn')).toBeDefined()
  expect(screen.getByText('0 vé')).toBeDefined()
  expect(screen.getByText('Đã nhận thanh toán sau giờ giữ ghế')).toBeDefined()
  expect(screen.getByRole('link', {name: 'Quay lại chọn ghế'}).getAttribute('href')).toBe('#/events/show/sessions/early')
  expect(screen.queryByRole('button', {name: /thanh toán thử|thử thanh toán lại/i})).toBeNull()
  expect(screen.queryByRole('region', {name: 'Vé của bạn'})).toBeNull()
  expect(state.keys).toEqual([])
})
