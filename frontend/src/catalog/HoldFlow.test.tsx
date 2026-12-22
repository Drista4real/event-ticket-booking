import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { BookingArea } from '../bookings/BookingArea'

const serverNow = '2027-01-20T11:05:00Z'
const startsAt = '2027-01-20T12:00:00Z'
const booking = { bookingId: 'order', sessionId: 'early', seatId: 's2', seatNumber: 'A02',
  eventId: 'show', eventVisibility: 'PUBLIC',
  eventName: 'Hòa nhạc', startsAt, bookedPrice: '12345678901234567.25', currency: 'VND',
  status: 'PENDING_PAYMENT', expiresAt: '2027-01-20T11:08:00Z', serverNow }
const paymentSummary = (bookingStatus = 'PENDING_PAYMENT') => Response.json({
  bookingId: booking.bookingId, bookingStatus, expiresAt: booking.expiresAt, attempts: [], tickets: [],
  reviewReferences: [], reviews: [], canRetry: bookingStatus === 'PENDING_PAYMENT',
})
const seats = (status = 'AVAILABLE', saleStatus = 'OPEN') => ({ sessionId: 'early', serverNow, saleStatus,
  seats: ['A01', 'A02'].map((seatNumber, i) => ({seatId: 's' + (i + 1), seatNumber, currency: 'VND',
    price: '150000.50', status: i ? 'AVAILABLE' : status})) })
const access = { userId: 'lan', token: 'token', onUnauthorized: vi.fn() }
afterEach(() => { cleanup(); localStorage.clear(); window.history.replaceState(null, '', '/'); vi.unstubAllGlobals(); vi.useRealTimers() })

async function choose(fetcher: (url: string, init: RequestInit) => Promise<Response>) {
  window.history.replaceState(null, '', '/#/events/show')
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (!url.startsWith('/api/v1/catalog/') && new Headers(init.headers).get('Authorization') !== 'Bearer token') return new Response(null, {status: 401})
    if (url === '/api/v1/catalog/events') return Response.json([{eventId: 'show', name: 'Hòa nhạc', nextStartsAt: startsAt, priceFrom: '150000.50'}])
    if (url === '/api/v1/catalog/events/show') return Response.json({eventId: 'show', name: 'Hòa nhạc', sessions: [{sessionId: 'early', startsAt}, {sessionId:'late', startsAt:'2027-01-20T14:00:00Z'}]})
    return fetcher(url, init)
  })
  const view = render(<BookingArea access={access} onSignIn={vi.fn()} />)
  fireEvent.click(await screen.findByRole('radio', {name: /19:00/}))
  return view
}

it('reloads a conflicting seat and keeps the original server deadline across a reload', async () => {
  let posts = 0
  let reads = 0
  let finish!: () => void
  const view = await choose(async (url, init) => {
    if (url.endsWith('/early/seats')) return Response.json(seats(posts ? 'HELD' : 'AVAILABLE'))
    if (url.endsWith('/early/holds') && init.method === 'POST') {
      posts++
      const {seatId} = JSON.parse(String(init.body))
      if (seatId === 's1') return Response.json({code: 'SEAT_HELD'}, {status: 409})
      if (seatId === 's2') return new Promise(resolve => { finish = () => resolve(Response.json(booking, {status: 201})) })
    }
    if (url.endsWith('/payment-summary')) return paymentSummary(reads >= 3 ? 'EXPIRED' : 'PENDING_PAYMENT')
    if (url.endsWith('/bookings/order')) {
      reads++
      return Response.json({...booking, serverNow: reads === 1 ? serverNow : '2027-01-20T11:07:59Z',
        status: reads >= 3 ? 'EXPIRED' : 'PENDING_PAYMENT'})
    }
    throw Error('Unexpected request')
  })
  const first = await screen.findByRole('checkbox', {name:/A01/})
  expect(first.closest("label")?.textContent).toMatch(/150\.000,50/)
  fireEvent.click(first)
  fireEvent.click(screen.getByRole('button', {name:'Giữ ghế'}))
  expect((await screen.findByRole('alert')).textContent).toMatch(/A01 vừa được người khác giữ/)
  expect((await screen.findByRole<HTMLInputElement>('checkbox', {name:/A01/})).disabled).toBe(true)
  const second = screen.getByRole('checkbox', {name:/A02/})
  fireEvent.click(second)
  const hold = screen.getByRole<HTMLButtonElement>('button', {name:'Giữ ghế'})
  fireEvent.click(hold)
  expect(hold.disabled).toBe(true)
  expect(screen.getByRole<HTMLInputElement>('radio', {name:/19:00/}).disabled).toBe(true)
  fireEvent.click(hold)
  expect(posts).toEqual(2)
  await act(async () => finish())
  expect((await screen.findByRole('timer')).textContent).toMatch(/03:00/)
  expect(screen.getByText(/12\.345\.678\.901\.234\.567,25/)).toBeDefined()
  view.unmount()
  const owner = render(<BookingArea access={access} onSignIn={vi.fn()} />)
  expect((await screen.findByRole('timer')).textContent).toMatch(/00:01/)
  await waitFor(() => expect(screen.getByText('Đơn hết hạn')).toBeDefined(), {timeout: 3000})
  expect(screen.queryByRole('button', {name: /thanh toán thử|thử thanh toán lại/i})).toBeNull()
  const back = screen.getByRole('link', {name: 'Quay lại chọn ghế'})
  expect(back.getAttribute('href')).toBe('#/events/show/sessions/early')
  fireEvent.click(back)
  expect((await screen.findByRole<HTMLInputElement>('radio', {name:/19:00/})).checked).toBe(true)
  expect(reads).toBe(3)
  owner.unmount()
  window.history.replaceState(null, '', '/#/')
  render(<BookingArea access={{...access, userId: "minh"}} onSignIn={vi.fn()} />)
  expect(await screen.findByRole('link', {name:/Hòa nhạc/})).toBeDefined()
  expect(screen.queryByRole('timer')).toBeNull()
})

it('disables even available seats after sales close', async () => {
  await choose(async () => Response.json(seats('SOLD', 'CLOSED')))
  expect((await screen.findByRole<HTMLInputElement>('checkbox', {name:/A02/})).disabled).toBe(true)
  expect(screen.getByText(/đóng bán/i)).toBeDefined()
})

it('requires refreshed inventory before another hold after a lost response', async () => {
  let sent = false
  await choose(async url => {
    if (url.endsWith('/holds')) { sent = true; throw Error('offline') }
    if (url === '/api/v1/bookings') return Response.json([])
    return Response.json(seats(sent ? 'HELD' : 'AVAILABLE'))
  })
  fireEvent.click(await screen.findByRole('checkbox', {name:/A01/}))
  fireEvent.click(screen.getByRole('button', {name:'Giữ ghế'}))
  await screen.findByRole('alert')
  expect((await screen.findByRole<HTMLInputElement>('checkbox', {name:/A01/})).disabled).toBe(true)
  expect(screen.queryByRole('timer')).toBeNull()
})

it('blocks an unresolved hold after visiting history or switching sessions', async () => {
  const post = vi.fn()
  await choose(async url => {
    if (url.endsWith('/holds')) { post(); throw Error('response lost') }
    if (url === '/api/v1/bookings') return Response.json([])
    if (url.endsWith('/late/seats')) return Response.json({...seats(), sessionId:'late'})
    return Response.json(seats())
  })
  fireEvent.click(await screen.findByRole('checkbox', {name:/A01/}))
  fireEvent.click(screen.getByRole('button', {name:'Giữ ghế'}))
  expect(await screen.findByRole('link', {name:'Kiểm tra đơn'})).toBeDefined()
  fireEvent.click(await screen.findByRole('checkbox', {name:/A01/}))
  const hold = screen.getByRole<HTMLButtonElement>('button', {name:'Giữ ghế'})
  expect(hold.disabled).toBe(true)

  fireEvent.click(screen.getByRole('link', {name:'Kiểm tra đơn'}))
  await screen.findByText('Bạn chưa có đơn đặt vé.')
  fireEvent.click(screen.getByRole('link', {name:'Quay lại chọn sự kiện'}))
  fireEvent.click(await screen.findByRole('link', {name:/Hòa nhạc/}))
  fireEvent.click(await screen.findByRole('radio', {name:/21:00/}))
  fireEvent.click(await screen.findByRole('checkbox', {name:/A01/}))
  expect(screen.getByRole<HTMLButtonElement>('button', {name:'Giữ ghế'}).disabled).toBe(false)

  fireEvent.click(screen.getByRole('radio', {name:/19:00/}))
  fireEvent.click(await screen.findByRole('checkbox', {name:/A01/}))
  expect(screen.getByRole('link', {name:'Kiểm tra đơn'})).toBeDefined()
  const sameHold = screen.getByRole<HTMLButtonElement>('button', {name:'Giữ ghế'})
  expect(sameHold.disabled).toBe(true)
  fireEvent.click(sameHold)
  expect(post).toHaveBeenCalledOnce()
})

it('shows the refreshed price and requires another click when the server rejects the old price', async () => {
  const requests: unknown[] = []
  await choose(async (url, init) => {
    if (url.endsWith('/holds')) {
      requests.push(JSON.parse(String(init.body)))
      return Response.json({code: 'PRICE_CHANGED'}, {status: 409})
    }
    const data = seats()
    if (requests.length) data.seats[0].price = '210000.75'
    return Response.json(data)
  })
  fireEvent.click(await screen.findByRole('checkbox', {name:/A01/}))
  fireEvent.click(screen.getByRole('button', {name:'Giữ ghế'}))
  const fresh = await screen.findByRole<HTMLInputElement>('checkbox', {name:/A01.*210\.000,75/})
  expect(fresh.checked).toBe(true)
  expect(screen.getByRole('alert').textContent).toMatch(/Giá ghế A01 đã thay đổi/)
  expect(requests).toEqual([{seatId: 's1', expectedPrice: '150000.50'}])
  fireEvent.click(screen.getByRole('button', {name:'Giữ ghế'}))
  await waitFor(() => expect(requests[1]).toEqual({seatId: 's1', expectedPrice: '210000.75'}))
})

it('rereads a visible booking on focus and reports an expired session', async () => {
  const unauthorized = vi.fn()
  window.history.replaceState(null, '', '/#/bookings/order')
  let valid = true
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.endsWith('/payment-summary')) return paymentSummary()
    return valid ? Response.json(booking) : new Response(null, {status:401})
  })
  render(<BookingArea access={{...access, onUnauthorized: unauthorized}} onSignIn={vi.fn()} />)
  await screen.findByRole('timer')
  valid = false
  fireEvent.focus(window)
  await waitFor(() => expect(unauthorized).toHaveBeenCalledOnce())
})

it('preserves the precision of a seat price above the safe integer range', async () => {
  const data = seats()
  data.seats[0].price = '12345678901234567.50'
  await choose(async () => Response.json(data))
  const seat = await screen.findByRole('checkbox', {name:/A01/})
  expect(seat.closest('label')?.textContent).toMatch(/12\.345\.678\.901\.234\.567,50/)
})

it('ignores a delayed seat response after changing sessions', async () => {
  let finish!: () => void
  await choose(async url => {
    if (url.endsWith('/early/seats')) return new Promise(resolve => {
      finish = () => resolve(Response.json(seats('AVAILABLE')))
    })
    return Response.json({...seats(), sessionId:'late', seats:[]})
  })
  fireEvent.click(screen.getByRole('radio', {name:/21:00/}))
  await screen.findByText(/đã kín chỗ/)
  await act(async () => finish())
  expect(screen.queryByRole('checkbox', {name:/A01/})).toBeNull()
  expect(screen.getByRole<HTMLInputElement>('radio', {name:/21:00/}).checked).toBe(true)
})

it('never extends the countdown or repeatedly refreshes at zero if the same snapshot returns', async () => {
  window.history.replaceState(null, '', '/#/bookings/order')
  let reads = 0
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.endsWith('/payment-summary')) return paymentSummary()
    reads++
    return Response.json({...booking, serverNow:'2027-01-20T11:07:59Z'})
  })
  render(<BookingArea access={access} onSignIn={vi.fn()} />)
  await screen.findByRole('timer')
  await waitFor(() => {
    expect(reads).toBe(2)
    expect(screen.getByRole('timer').textContent).toBe('00:00')
  }, {timeout: 3000})
})

it('offers the existing order for the same seat and session after a lost hold response', async () => {
  let posts = 0
  let historyReads = 0
  let held = false
  const recovered = {...booking, bookingId: 'recovered', seatId: 's1', seatNumber: 'A01', ticketCount: 0}
  await choose(async (url, init) => {
    if (url.endsWith('/holds') && init.method === 'POST') {
      posts++
      held = true
      throw Error('response lost')
    }
    if (url === '/api/v1/bookings') {
      historyReads++
      return Response.json([
        {...recovered, bookingId: 'wrong-session', sessionId: 'late'},
        {...recovered, bookingId: 'different-seat', seatId: 's2', seatNumber: 'A02'},
        recovered,
      ])
    }
    if (url.endsWith('/bookings/recovered')) return Response.json(recovered)
    if (url.endsWith('/payment-summary')) return Response.json({
      bookingId: recovered.bookingId, bookingStatus: recovered.status, expiresAt: recovered.expiresAt,
      attempts: [], tickets: [], reviewReferences: [], reviews: [], canRetry: true,
    })
    return Response.json(seats(held ? 'HELD' : 'AVAILABLE'))
  })
  fireEvent.click(await screen.findByRole('checkbox', {name: /A01/}))
  fireEvent.click(screen.getByRole('button', {name: 'Giữ ghế'}))
  const link = await screen.findByRole('link', {name: 'Mở đơn hiện có'})
  expect(link.getAttribute('href')).toBe('#/bookings/recovered')
  fireEvent.click(link)
  await screen.findByRole('heading', {name: 'Thông tin giữ ghế'})
  expect(await screen.findByText('Hòa nhạc', {selector: 'h2'})).toBeDefined()
  expect(historyReads).toBe(1)
  expect(posts).toBe(1)
})

it('shows empty history and offers a route back to choosing an event', async () => {
  window.history.replaceState(null, '', '/#/bookings')
  vi.stubGlobal('fetch', async (url: string) => Response.json(url === '/api/v1/bookings' ? [] : [
    {eventId: 'one', name: 'Hòa nhạc'}
  ]))
  render(<BookingArea access={access} onSignIn={vi.fn()} />)
  expect(await screen.findByText('Bạn chưa có đơn đặt vé.')).toBeDefined()
  fireEvent.click(screen.getByRole('link', {name: 'Quay lại chọn sự kiện'}))
  expect(await screen.findByRole('link', {name:/Hòa nhạc/})).toBeDefined()
})

it('shows the stopped event and a home link when an old event or session URL returns 410', async () => {
  window.history.replaceState(null, '', '/#/events/show/sessions/early')
  const fetcher = vi.fn(async () => Response.json({code: 'EVENT_SALES_STOPPED'}, {status: 410}))
  vi.stubGlobal('fetch', fetcher)
  render(<BookingArea onSignIn={vi.fn()} />)
  await screen.findByRole('heading', { name: 'Sự kiện đã ngừng bán' })
  expect(screen.getByRole('link', { name: /Trang chủ/ }).getAttribute('href')).toBe('#/')
  expect(screen.queryByRole('button', { name: 'Thử lại' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Giữ ghế' })).toBeNull()
  expect(fetcher).toHaveBeenCalledOnce()
})

it.each([
  ['HELD', 'Đang được giữ'],
  ['SOLD', 'Đã bán'],
])('reads A01 as %s when reopening the same session URL after sales resume', async (seatStatus, label) => {
  const href = '#/events/show/sessions/early'
  window.history.replaceState(null, '', '/' + href)
  let stopped = true
  const fetcher = vi.fn(async (url: string, _init?: RequestInit) => {
    if (stopped) return Response.json({code: 'EVENT_SALES_STOPPED'}, {status: 410})
    if (url === '/api/v1/catalog/events/show') {
      return Response.json({eventId: 'show', name: 'Hòa nhạc', sessions: [{sessionId: 'early', startsAt}]})
    }
    if (url === '/api/v1/catalog/sessions/early/seats') return Response.json(seats(seatStatus))
    throw Error('Unexpected request: ' + url)
  })
  vi.stubGlobal('fetch', fetcher)
  const minhAccess = {...access, userId: 'minh'}
  const oldView = render(<BookingArea access={minhAccess} onSignIn={vi.fn()} />)
  await screen.findByRole('heading', {name: 'Sự kiện đã ngừng bán'})
  oldView.unmount()

  stopped = false
  render(<BookingArea access={minhAccess} onSignIn={vi.fn()} />)
  const a01 = await screen.findByRole<HTMLInputElement>('checkbox', {name: new RegExp('A01.*' + label)})
  expect(window.location.hash).toBe(href)
  expect(screen.getByRole<HTMLInputElement>('radio', {name: /19:00/}).checked).toBe(true)
  expect(a01.disabled).toBe(true)
  const hold = screen.getByRole<HTMLButtonElement>('button', {name: 'Giữ ghế'})
  expect(hold.disabled).toBe(true)
  fireEvent.click(hold)
  expect(fetcher.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
})

it('ends seat selection for the entire event after the server rejects a stale hold', async () => {
  const post = vi.fn()
  await choose(async url => {
    if (url.endsWith('/holds')) {
      post()
      return Response.json({code: 'EVENT_SALES_STOPPED'}, {status: 409})
    }
    return Response.json(seats())
  })
  fireEvent.click(await screen.findByRole('checkbox', {name:/A01/}))
  fireEvent.click(screen.getByRole('button', {name:'Giữ ghế'}))
  await screen.findByRole('heading', {name: 'Sự kiện đã ngừng bán'})
  expect(screen.queryByRole('radio', {name:/21:00/})).toBeNull()
  expect(screen.queryByRole('timer')).toBeNull()
  expect(screen.queryByText(/vừa được người khác giữ/)).toBeNull()
  expect(post).toHaveBeenCalledOnce()
})

it('clears a seat choice restored after sign-in when the current inventory returns 410', async () => {
  window.history.replaceState(null, '', '/#/events/show/sessions/early')
  const fetcher = vi.fn(async (url: string) => url.endsWith('/early/seats')
    ? Response.json({code: 'EVENT_SALES_STOPPED'}, {status: 410})
    : Response.json({eventId: 'show', name: 'Hòa nhạc', sessions: [{sessionId: 'early', startsAt}]}))
  vi.stubGlobal('fetch', fetcher)
  const handled = vi.fn()
  render(<BookingArea access={access} onSignIn={vi.fn()} onResumeHandled={handled}
    resume={{ eventName: 'Hòa nhạc', sessionId: 'early', startsAt, seats: [seats().seats[0]] }} />)
  await screen.findByRole('heading', {name: 'Sự kiện đã ngừng bán'})
  await waitFor(() => expect(handled).toHaveBeenCalledOnce())
  expect(fetcher.mock.calls.some(([url]) => url.endsWith('/holds'))).toBe(false)
  expect(screen.queryByRole('button', {name: 'Giữ ghế'})).toBeNull()
})

it.each([false, true])('keeps access to the order after losing a hold response and then seeing a stopped event (found %s)', async foundOrder => {
  let posted = false
  await choose(async url => {
    if (url.endsWith('/holds')) { posted = true; throw Error('response lost') }
    if (url === '/api/v1/bookings') return Response.json(foundOrder ? [
      {...booking, bookingId: 'recovered', seatId: 's1', seatNumber: 'A01'},
    ] : [])
    if (posted) return Response.json({code: 'EVENT_SALES_STOPPED'}, {status: 410})
    return Response.json(seats())
  })
  fireEvent.click(await screen.findByRole('checkbox', {name:/A01/}))
  fireEvent.click(screen.getByRole('button', {name:'Giữ ghế'}))
  await screen.findByRole('heading', {name: 'Sự kiện đã ngừng bán'})
  const link = foundOrder ? 'Mở đơn hiện có' : 'Kiểm tra đơn'
  expect(screen.getByRole('link', {name: link}).getAttribute('href'))
    .toBe(foundOrder ? '#/bookings/recovered' : '#/bookings')
})

it('limits a group to six, supports deselection and adds decimals without losing precision', async () => {
  const available = Array.from({length: 7}, (_, i) => ({...seats().seats[0], seatId: 's' + i, seatNumber: 'B0' + i,
    price: i === 0 ? '99999999999999999.99' : '100000.01'}))
  await choose(async () => Response.json({...seats(), seats: available}))
  const boxes = await screen.findAllByRole<HTMLInputElement>('checkbox')
  const button = screen.getByRole<HTMLButtonElement>('button', {name: 'Giữ ghế'})
  expect(button.disabled).toBe(true)
  boxes.slice(0, 6).forEach(box => fireEvent.click(box))
  expect(screen.getByText(/100\.000\.000\.000\.500\.000,04/)).toBeDefined()
  expect(boxes[6].disabled).toBe(true)
  expect(boxes[0].disabled).toBe(false)
  fireEvent.click(boxes[0])
  expect(boxes[6].disabled).toBe(false)
  fireEvent.click(boxes[6])
  expect(screen.getByText(/600\.000,06/)).toBeDefined()
  boxes.slice(1).forEach(box => fireEvent.click(box))
  expect(button.disabled).toBe(true)
})

it('recovers only the full seat set in the same session after losing a response', async () => {
  const post = vi.fn()
  await choose(async (url, init) => {
    if (url.endsWith('/seats')) return Response.json(seats())
    if (url.endsWith('/holds')) { post(JSON.parse(String(init.body))); throw Error('lost') }
    if (url.endsWith('/bookings')) return Response.json([
      {...booking, bookingId: 'partial'},
      {...booking, bookingId: 'both', items: seats().seats.reverse()},
    ])
    throw Error(url)
  })
  const boxes = await screen.findAllByRole('checkbox')
  boxes.forEach(box => fireEvent.click(box))
  fireEvent.click(screen.getByRole('button', {name: 'Giữ ghế'}))
  expect((await screen.findByRole('link', {name: 'Mở đơn hiện có'})).getAttribute('href')).toBe('#/bookings/both')
  expect(post).toHaveBeenCalledExactlyOnceWith({seats: [
    {seatId:'s1',expectedPrice:'150000.50'}, {seatId:'s2',expectedPrice:'150000.50'}
  ]})
})
