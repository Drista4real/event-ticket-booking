import { expect, test, type Page, type Route } from '@playwright/test'
import type { SalesDecision, StopDecision } from '../src/admin/adminEvent'

const eventId = '6ac57c04-1717-4570-9451-fa21838ee0dd'
const subject = '6ac57c04-1717-4570-9451-fa21838ee0aa'
const workshop = 'Workshop in tranh nổi'
const path = '/api/v1/admin/events'
const event = {
  eventId, name: workshop, saleStatus: 'OPEN',
  organizer: { subject: '6ac57c04-1717-4570-9451-fa21838ee0bb', displayName: 'Mai' },
}

function stopHistory({ eventId, adminSubject, stoppedAt, reason }: StopDecision): SalesDecision {
  return { eventId, revision: 1, kind: 'STOP', adminSubject, decidedAt: stoppedAt, reason }
}

async function mockLogin(page: Page, account: string, owner: string) {
  const expires = Math.floor(Date.now() / 1000) + 3600
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const token = [encode({ alg: 'ES256', typ: 'JWT' }),
    encode({ sub: owner, exp: expires, role: 'authenticated' }), 'dGVzdA'].join('.')
  const email = account + '@example.test'

  await page.route('http://127.0.0.1:54321/auth/v1/token?grant_type=password', async route => {
    expect(route.request().postDataJSON()).toMatchObject({ email, password: 'test-password' })
    return route.fulfill({ json: {
      token_type: 'bearer', access_token: token, refresh_token: 'test-refresh',
      expires_in: 3600, expires_at: expires, user: { id: owner, email, aud: 'authenticated',
        role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' },
    } })
  })
  return token
}

async function signIn(page: Page, account: string) {
  await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible()
  await page.getByLabel('Email').fill(account + '@example.test')
  await page.getByLabel('Mật khẩu', { exact: true }).fill('test-password')
  await page.getByRole('button', { name: 'Đăng nhập' }).click()
}

test('opens /admin from a phone, signs in and reads seat counts for the exact event', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 })
  const token = await mockLogin(page, 'admin', subject)
  await page.route('**/api/v1/**', async route => {
    const request = route.request()
    expect(request.headers().authorization).toBe('Bearer ' + token)
    const url = new URL(request.url())
    if (url.pathname === '/api/v1/me/avatar') return route.fulfill({ status: 204 })
    if (url.pathname === '/api/v1/me/capabilities') return route.fulfill({ json: { canAdmin: true, canOrganize: false } })
    if (url.pathname === path) {
      const query = url.searchParams.get('q')
      return route.fulfill({ json: !query || query === eventId ? [event] : [] })
    }
    expect(url.pathname).toBe(path + '/' + eventId)
    return route.fulfill({ json: {
      ...event, asOf: '2027-01-20T11:30:00Z', stop: null, revision: 0, history: [],
      sessions: [{ sessionId: 'early', startsAt: '2027-01-20T12:00:00Z', saleStatus: 'OPEN',
        available: 18, held: 1, sold: 1, eligibleIfReopened: true }],
    } })
  })

  await page.goto('/admin')
  await expect(page).toHaveURL(/\/#\/admin$/)
  await signIn(page, 'admin')
  const search = page.getByRole('searchbox', { name: 'Tên hoặc mã sự kiện' })
  await search.fill(eventId)
  const searched = page.waitForRequest(request => new URL(request.url()).searchParams.get('q') === eventId)
  await search.press('Enter')
  await searched
  await page.getByRole('link', { name: workshop }).click()

  const stats = page.getByRole('region', { name: 'Số ghế theo suất' })
  await expect(page.getByRole('heading', { name: workshop })).toBeVisible()
  await expect(stats.getByRole('row', { name: /19:00/ })).toContainText('18')
  expect(await stats.evaluate(region => region.scrollWidth > region.clientWidth)).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  await stats.focus()
  await expect(stats).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => stats.evaluate(region => region.scrollLeft)).toBeGreaterThan(0)
  await page.reload()
  await expect(page.getByRole('table', { name: 'Số ghế theo suất' })).toBeVisible()
})

test('cancels safely, stops the exact event and rejects the seat page Minh already opened', async ({ page, browser, baseURL }) => {
  await page.setViewportSize({ width: 360, height: 760 })
  const adminToken = await mockLogin(page, 'admin', subject)
  const detailPath = path + '/' + eventId
  const startsAt = '2027-01-20T12:00:00Z'
  const decision = { eventId, adminSubject: subject, reason: 'Sự kiện bị đăng trùng', stoppedAt: '2027-01-20T11:30:00Z' }
  let posts = 0
  await page.route('**/api/v1/**', async route => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    expect(request.headers().authorization).toBe('Bearer ' + adminToken)
    if (pathname === '/api/v1/me/avatar') return route.fulfill({ status: 204 })
    if (pathname === '/api/v1/me/capabilities') return route.fulfill({ json: { canAdmin: true, canOrganize: false } })
    if (pathname === detailPath + '/stop-sales') {
      expect(request.method()).toBe('POST')
      expect(request.postDataJSON()).toEqual({ reason: decision.reason, expectedRevision: 0 })
      posts++
      return route.fulfill({ status: 201, json: decision })
    }
    expect(pathname).toBe(detailPath)
    return route.fulfill({ json: {
      ...event, asOf: decision.stoppedAt, stop: posts ? decision : null, revision: posts ? 1 : 0,
      history: posts ? [stopHistory(decision)] : [],
      saleStatus: posts ? 'STOPPED' : 'OPEN',
      sessions: [{ sessionId: 'early', startsAt, saleStatus: posts ? 'CLOSED' : 'OPEN',
        available: 20, held: 0, sold: 0, eligibleIfReopened: true }],
    } })
  })

  const customer = await browser.newPage({ baseURL })
  try {
    const customerToken = await mockLogin(customer, 'minh', '6ac57c04-1717-4570-9451-fa21838ee0cc')
    const oldUrl = '/#/events/' + eventId + '/sessions/early'
    const gone = { code: 'EVENT_SALES_STOPPED' }
    await customer.route('**/api/v1/**', async route => {
      const request = route.request()
      const { pathname } = new URL(request.url())
      if (pathname === '/api/v1/me/avatar') return route.fulfill({ status: 204 })
      if (pathname === '/api/v1/me/capabilities') return route.fulfill({ json: {canAdmin: false, canOrganize: false} })
      if (pathname === '/api/v1/catalog/events') return route.fulfill({ json: [] })
      if (pathname.endsWith('/early/holds')) {
        expect(request.headers().authorization).toBe('Bearer ' + customerToken)
        expect(posts).toBe(1)
        return route.fulfill({ status: 409, json: gone })
      }
      if (pathname.endsWith('/early/seats')) return route.fulfill({ json: {
        sessionId: 'early', saleStatus: 'OPEN', serverNow: decision.stoppedAt,
        seats: [{seatId: 'available', seatNumber: 'A01', price: '150000', currency: 'VND', status: 'AVAILABLE'}],
      } })
      expect(pathname).toBe('/api/v1/catalog/events/' + eventId)
      if (posts) return route.fulfill({ status: 410, json: gone })
      return route.fulfill({ json: { ...event, sessions: [{ sessionId: 'early', startsAt }] } })
    })

    await customer.goto('/#/sign-in')
    await signIn(customer, 'minh')
    await expect(customer.getByRole('link', { name: 'Tài khoản của tôi', exact: true })).toBeVisible()
    await customer.goto(oldUrl)
    await customer.getByRole('checkbox', { name: /A01/ }).check()

    await page.goto('/#/admin/events/' + eventId)
    await signIn(page, 'admin')
    const stop = page.getByRole('button', { name: 'Ngừng bán', exact: true })
    const dialog = page.getByRole('dialog', { name: 'Xác nhận ngừng bán' })
    await stop.click()
    await expect(dialog.getByText(eventId, { exact: true })).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Quay lại' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(stop).toBeFocused()
    expect(posts).toBe(0)

    await stop.click()
    await dialog.getByLabel('Lý do ngừng bán').fill(decision.reason)
    await dialog.getByRole('button', { name: 'Xác nhận ngừng bán' }).click()
    await expect(page.getByRole('heading', { name: 'Lịch sử bán vé' })).toBeFocused()
    await expect(page.getByText(decision.reason)).toBeVisible()

    await customer.getByRole('button', { name: 'Giữ ghế' }).click()
    await expect(customer.getByRole('heading', { name: 'Sự kiện đã ngừng bán' })).toBeVisible()
    await expect(customer.getByRole('button', { name: 'Giữ ghế' })).toHaveCount(0)
    await customer.reload()
    await expect(customer.getByRole('heading', { name: 'Sự kiện đã ngừng bán' })).toBeVisible()
    expect(posts).toBe(1)
  } finally {
    await customer.close()
  }
})

test('Lan pays for a hold after sales stop and finds both tickets after signing in again', async ({ page, browser, baseURL }) => {
  const adminToken = await mockLogin(page, 'admin', subject)
  const detailPath = path + '/' + eventId
  const decision = { eventId, adminSubject: subject, reason: 'Ngừng mở bán thêm', stoppedAt: '2027-01-20T11:41:00Z' }
  const expiresAt = '2027-01-20T11:43:00Z'
  const hold = { bookingId: 'booking-held-before-stop', eventId, eventVisibility: 'PUBLIC', eventName: workshop,
    sessionId: 'early', startsAt: '2027-01-20T12:00:00Z', seatId: 'a01', seatNumber: 'A01',
    bookedPrice: '150000', currency: 'VND', expiresAt }
  const old = { ...hold, bookingId: 'booking-paid-before-stop', sessionId: 'late', startsAt: '2027-01-20T14:00:00Z' }
  const newTicket = 'lan-ticket-paid-after-stop'
  const oldTicket = 'lan-ticket-paid-before-stop'
  const attemptId = 'lan-attempt-after-stop'
  let stopped = false
  let payment: 'HELD' | 'PENDING' | 'PAID' = 'HELD'

  await page.route('**/api/v1/**', async route => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    expect(request.headers().authorization).toBe('Bearer ' + adminToken)
    if (pathname === '/api/v1/me/avatar') return route.fulfill({ status: 204 })
    if (pathname === '/api/v1/me/capabilities') return route.fulfill({ json: { canAdmin: true, canOrganize: false } })
    if (pathname === detailPath + '/stop-sales') {
      expect(request.method()).toBe('POST')
      expect(request.postDataJSON()).toEqual({ reason: decision.reason, expectedRevision: 0 })
      stopped = true
      return route.fulfill({ status: 201, json: decision })
    }
    expect(pathname).toBe(detailPath)
    return route.fulfill({ json: {
      ...event, asOf: decision.stoppedAt, stop: stopped ? decision : null, revision: stopped ? 1 : 0,
      history: stopped ? [stopHistory(decision)] : [],
      saleStatus: stopped ? 'STOPPED' : 'OPEN',
      sessions: [hold, old].map(order => ({ sessionId: order.sessionId, startsAt: order.startsAt,
        saleStatus: stopped ? 'CLOSED' : 'OPEN', available: 19, eligibleIfReopened: true,
        held: order === hold && payment !== 'PAID' ? 1 : 0, sold: order === old || payment === 'PAID' ? 1 : 0 })),
    } })
  })

  const lan = await browser.newPage({ baseURL, viewport: { width: 360, height: 760 } })
  const minh = await browser.newPage({ baseURL })
  try {
    const lanToken = await mockLogin(lan, 'lan', '6ac57c04-1717-4570-9451-fa21838ee0ee')
    const minhToken = await mockLogin(minh, 'minh', '6ac57c04-1717-4570-9451-fa21838ee0cc')
    await lan.route('**/auth/v1/logout**', route => route.fulfill({ status: 204 }))
    const api = '/api/v1/bookings'
    async function customerApi(route: Route) {
      const request = route.request()
      const { pathname } = new URL(request.url())
      if (pathname === '/api/v1/catalog/events') return route.fulfill({ json: stopped ? [] : [event] })
      if (pathname === '/api/v1/catalog/events/' + eventId && stopped) {
        return route.fulfill({ status: 410, json: { code: 'EVENT_SALES_STOPPED' } })
      }

      const auth = request.headers().authorization
      expect(['Bearer ' + lanToken, 'Bearer ' + minhToken]).toContain(auth)
      if (pathname === '/api/v1/me/avatar') return route.fulfill({ status: 204 })
      if (pathname === '/api/v1/me/capabilities') return route.fulfill({ json: { canAdmin: false, canOrganize: false } })
      const lanOwnsRequest = auth === 'Bearer ' + lanToken
      const orders = [hold, old].map(order => {
        const paid = order === old || payment === 'PAID'
        return { ...order, status: paid ? 'CONFIRMED' : 'PENDING_PAYMENT', ticketCount: paid ? 1 : 0 }
      })
      if (pathname === api) return route.fulfill({ json: lanOwnsRequest ? orders : [] })
      const [bookingId, resource] = pathname.slice(api.length + 1).split('/')
      const order = orders.find(candidate => candidate.bookingId === bookingId)
      if (!lanOwnsRequest || !order) return route.fulfill({ status: 404 })
      if (!resource) return route.fulfill({ json: { ...order, eventSalesStopped: stopped, serverNow: decision.stoppedAt } })
      if (resource === 'payment-summary') {
        const paid = order.ticketCount === 1
        const ticketId = bookingId === old.bookingId ? oldTicket : newTicket
        return route.fulfill({ json: { bookingId, bookingStatus: order.status, canRetry: payment === 'HELD' && !paid,
          attempts: paid || payment === 'PENDING' ? [{ attemptId, status: paid ? 'SUCCESS' : 'PENDING' }] : [],
          tickets: paid ? [{ ticketId, seatNumber: order.seatNumber }] : [], reviews: [] } })
      }
      expect(bookingId).toBe(hold.bookingId)
      expect(stopped).toBe(true)
      expect(request.method()).toBe('POST')
      if (pathname === api + '/' + hold.bookingId + '/payments') {
        expect(request.headers()['idempotency-key']).toBeTruthy()
        expect(payment).toBe('HELD')
        payment = 'PENDING'
        return route.fulfill({ status: 201, json: { attemptId, status: 'PENDING', expiresAt } })
      }
      expect(pathname).toBe(api + '/' + hold.bookingId + '/payments/' + attemptId + '/simulate')
      expect(payment).toBe('PENDING')
      payment = 'PAID'
      return route.fulfill({ status: 204 })
    }
    await lan.route('**/api/v1/**', customerApi)
    await minh.route('**/api/v1/**', customerApi)

    const history = lan.getByRole('link', { name: 'Đơn của tôi', exact: true })
    const tickets = lan.getByRole('region', { name: 'Vé của bạn' })
    const oldOrder = '/#/bookings/' + old.bookingId
    const heldOrder = '/#/bookings/' + hold.bookingId
    await lan.goto(oldOrder)
    await signIn(lan, 'lan')
    await expect(tickets.getByText(oldTicket, { exact: true })).toBeVisible()
    await history.click()
    await lan.getByRole('link', { name: /^Xem đơn.*19:00/ }).click()
    const pay = lan.getByRole('button', { name: 'Thanh toán thử', exact: true })
    await expect(pay).toBeEnabled()

    await page.goto('/#/admin/events/' + eventId)
    await signIn(page, 'admin')
    await page.getByRole('button', { name: 'Ngừng bán', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Xác nhận ngừng bán' })
    await dialog.getByLabel('Lý do ngừng bán').fill(decision.reason)
    await dialog.getByRole('button', { name: 'Xác nhận ngừng bán' }).click()
    await expect(page.getByRole('heading', { name: 'Lịch sử bán vé' })).toBeVisible()

    await lan.reload()
    await pay.click()
    await expect(tickets.getByText(newTicket, { exact: true })).toBeVisible()
    await expect(tickets.getByRole('listitem')).toHaveCount(1)
    await lan.getByRole('link', { name: 'Tài khoản của tôi' }).click()
    await lan.getByRole('button', { name: 'Đăng xuất' }).click()
    await expect(lan.getByRole('link', { name: 'Đăng nhập', exact: true })).toBeVisible()
    await lan.goto('/#/bookings')
    await signIn(lan, 'lan')
    await lan.getByRole('link', { name: /^Xem vé.*19:00/ }).click()
    await expect(tickets.getByText(newTicket, { exact: true })).toBeVisible()
    await history.click()
    await lan.getByRole('link', { name: /^Xem vé.*21:00/ }).click()
    await expect(tickets.getByText(oldTicket, { exact: true })).toBeVisible()

    await minh.goto(oldOrder)
    await signIn(minh, 'minh')
    await expect(minh.getByText('Không tìm thấy đơn giữ ghế.', { exact: true })).toBeVisible()
    await minh.goto(heldOrder)
    await expect(minh.getByText('Không tìm thấy đơn giữ ghế.', { exact: true })).toBeVisible()
    await expect(minh.getByRole('region', { name: 'Vé của bạn' })).toHaveCount(0)
  } finally {
    await lan.close()
    await minh.close()
  }
})

test('reopens only Mai’s workshop and accepts A01 only at 19:00 on an old link', async ({ page, browser, baseURL }) => {
  const otherId = '6ac57c04-1717-4570-9451-fa21838ee0ee'
  const other = { ...event, eventId: otherId, organizer: { subject: 'an', displayName: 'An' } }
  const adminPath = path + '/' + eventId
  const publicPath = '/api/v1/catalog/events'
  const asOf = '2027-01-20T11:30:00Z'
  const previousTime = '2027-01-20T09:30:00Z'
  const sessions = [
    { sessionId: 'past', startsAt: '2027-01-20T10:00:00Z', eligibleIfReopened: false },
    { sessionId: 'early', startsAt: '2027-01-20T12:00:00Z', eligibleIfReopened: true },
    { sessionId: 'late', startsAt: '2027-01-20T14:00:00Z', eligibleIfReopened: false },
  ]
  const stop = { eventId, adminSubject: subject, stoppedAt: asOf, reason: 'Chờ xác nhận địa điểm' }
  const decision = { eventId, revision: 2, kind: 'REOPEN', adminSubject: subject, decidedAt: asOf,
    reason: 'Địa điểm đã sẵn sàng' }
  const bookingId = 'minh-19-a01'
  const expiresAt = '2027-01-20T11:40:00Z'
  const attempted: string[] = []
  const accepted: string[] = []
  let phase: 'before' | 'stopped' | 'reopened' = 'before'
  let reopenCount = 0

  await page.setViewportSize({ width: 360, height: 760 })
  const adminToken = await mockLogin(page, 'admin', subject)
  await page.route('**/api/v1/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    expect(request.headers().authorization).toBe('Bearer ' + adminToken)
    if (url.pathname === '/api/v1/me/avatar') return route.fulfill({ status: 204 })
    if (url.pathname === '/api/v1/me/capabilities') return route.fulfill({ json: { canAdmin: true, canOrganize: false } })
    if (url.pathname === path) {
      const query = url.searchParams.get('q')
      const results = query === eventId ? [event] : [event, other]
      return route.fulfill({ json: results.map(item => ({ ...item, saleStatus: 'STOPPED' })) })
    }
    if (url.pathname === adminPath + '/reopen-sales') {
      expect(request.method()).toBe('POST')
      expect(request.postDataJSON()).toEqual({ reason: decision.reason, expectedRevision: 1 })
      expect(phase).toBe('stopped')
      phase = 'reopened'
      reopenCount++
      return route.fulfill({ status: 201, json: decision })
    }
    expect(url.pathname).toBe(adminPath)
    return route.fulfill({ json: { ...event, asOf,
      revision: phase === 'reopened' ? 2 : 1, stop: phase === 'reopened' ? null : stop,
      history: phase === 'reopened' ? [stopHistory(stop), decision] : [stopHistory(stop)],
      saleStatus: phase === 'reopened' ? 'OPEN' : 'STOPPED',
      sessions: sessions.map(slot => ({ ...slot, available: 1, held: 0, sold: 0,
        saleStatus: phase === 'reopened' && slot.eligibleIfReopened ? 'OPEN' : 'CLOSED' })),
    } })
  })

  const context = await browser.newContext({ baseURL })
  try {
    const minh = await context.newPage()
    const minhToken = await mockLogin(minh, 'minh', '6ac57c04-1717-4570-9451-fa21838ee0cc')
    const oldUrl = (slot: string) => '/#/events/' + eventId + '/sessions/' + slot
    const gone = { code: 'EVENT_SALES_STOPPED' }
    const a01 = { seatId: 'a01', seatNumber: 'A01', price: '150000', currency: 'VND', status: 'AVAILABLE' }
    const card = { ...event, nextStartsAt: sessions[1].startsAt, priceFrom: '150000', imageUrl: null }
    await context.route('**/api/v1/**', async route => {
      const request = route.request()
      const { pathname } = new URL(request.url())
      if (pathname === '/api/v1/me/avatar') return route.fulfill({ status: 204 })
      if (pathname === '/api/v1/me/capabilities') return route.fulfill({ json: { canAdmin: false, canOrganize: false } })
      if (pathname === publicPath) {
        if (phase === 'before') return route.fulfill({ json: [card, { ...card, eventId: otherId }] })
        return route.fulfill({ json: phase === 'reopened' ? [card] : [] })
      }
      if (pathname === publicPath + '/' + otherId) return route.fulfill({ status: 410, json: gone })
      if (pathname === publicPath + '/' + eventId) {
        if (phase === 'stopped') return route.fulfill({ status: 410, json: gone })
        const visible = phase === 'before' ? sessions : sessions.filter(slot => slot.eligibleIfReopened)
        return route.fulfill({ json: { ...card, sessions: visible } })
      }
      const [, slotId, resource] = pathname.match(/\/sessions\/([^/]+)\/(seats|holds)$/) ?? []
      if (resource === 'seats') {
        const open = phase === 'before' || (phase === 'reopened' && slotId === 'early')
        return route.fulfill({ json: { sessionId: slotId, saleStatus: open ? 'OPEN' : 'CLOSED',
          serverNow: phase === 'before' ? previousTime : asOf, seats: open ? [a01] : [] } })
      }
      if (resource === 'holds') {
        expect(request.method()).toBe('POST')
        expect(request.headers().authorization).toBe('Bearer ' + minhToken)
        expect(request.postDataJSON()).toEqual({ seatId: a01.seatId, expectedPrice: a01.price })
        attempted.push(slotId)
        if (phase !== 'reopened' || slotId !== 'early') {
          return route.fulfill({ status: 409, json: { code: 'SESSION_CLOSED' } })
        }
        accepted.push(slotId)
        return route.fulfill({ status: 201, json: { bookingId } })
      }
      const bookingPath = '/api/v1/bookings/' + bookingId
      if (pathname === bookingPath + '/payment-summary') return route.fulfill({ json: { bookingId,
        bookingStatus: 'PENDING_PAYMENT', canRetry: true, attempts: [], tickets: [], reviews: [] } })
      expect(pathname).toBe(bookingPath)
      return route.fulfill({ json: { bookingId, eventId, eventName: workshop, eventVisibility: 'PUBLIC',
        eventSalesStopped: false, sessionId: 'early', startsAt: sessions[1].startsAt, seatId: a01.seatId,
        seatNumber: 'A01', bookedPrice: a01.price, currency: 'VND', expiresAt, serverNow: asOf, status: 'PENDING_PAYMENT' } })
    })

    await minh.goto('/#/sign-in')
    await signIn(minh, 'minh')
    await expect(minh.getByRole('link', { name: 'Tài khoản của tôi', exact: true })).toBeVisible()
    await expect(minh).toHaveURL(/\/#\/$/)
    const staleTabs = await Promise.all(['past', 'late'].map(async slotId => {
      const tab = await context.newPage()
      await tab.goto(oldUrl(slotId))
      await tab.getByRole('checkbox', { name: /A01/ }).check()
      return tab
    }))

    phase = 'stopped'
    await minh.reload()
    await expect(minh.getByText('Chưa có sự kiện sắp tới.')).toBeVisible()
    await page.goto('/admin')
    await signIn(page, 'admin')
    await expect(page.getByRole('link', { name: workshop })).toHaveCount(2)
    const search = page.getByRole('searchbox', { name: 'Tên hoặc mã sự kiện' })
    await search.fill(eventId)
    await search.press('Enter')
    await expect(page.getByRole('link', { name: workshop })).toHaveCount(1)
    await page.getByRole('link', { name: workshop }).click()
    await page.getByRole('button', { name: 'Mở bán lại', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Xác nhận mở bán lại' })
    await expect(dialog.getByText(eventId, { exact: true })).toBeVisible()
    await expect(dialog.getByText('Mai', { exact: true })).toBeVisible()
    await expect(dialog.getByText(/19:00/)).toBeVisible()
    await expect(dialog.getByText('Có thể nhận khách')).toHaveCount(1)
    await expect(dialog.getByText('Đã đến giờ bắt đầu')).toBeVisible()
    await expect(dialog.getByText('Suất đã đóng bán')).toBeVisible()
    expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
    await dialog.getByLabel('Lý do mở bán lại').fill(decision.reason)
    await dialog.getByRole('button', { name: 'Xác nhận mở bán lại' }).click()
    await expect(page.getByText('Đã mở bán lại sự kiện.')).toBeVisible()
    expect(reopenCount).toBe(1)

    await minh.reload()
    await expect(minh.getByRole('link', { name: new RegExp(workshop) })).toHaveAttribute('href', '#/events/' + eventId)
    await minh.goto(oldUrl('early'))
    const sessionChoices = minh.getByRole('group', { name: /Chọn giờ tham dự/ }).getByRole('radio')
    await expect(sessionChoices).toHaveCount(1)
    await expect(sessionChoices).toBeChecked()
    await expect(sessionChoices).toHaveAccessibleName(/19:00/)
    await minh.getByRole('checkbox', { name: /A01/ }).check()
    await minh.getByRole('button', { name: 'Giữ ghế', exact: true }).click()
    await expect(minh.getByText(bookingId, { exact: true })).toBeVisible()

    for (const tab of staleTabs) {
      await tab.getByRole('button', { name: 'Giữ ghế', exact: true }).click()
      await expect(tab.getByText('Suất diễn đã đóng bán. Vui lòng chọn suất khác.')).toBeVisible()
      await tab.reload()
      await expect(tab.getByText('Suất đã chọn không còn mở bán.')).toBeVisible()
      await expect(tab.getByRole('button', { name: 'Giữ ghế', exact: true })).toHaveCount(0)
    }
    await minh.goto('/#/events/' + otherId)
    await expect(minh.getByRole('heading', { name: 'Sự kiện đã ngừng bán' })).toBeVisible()
    expect(attempted).toEqual(['early', 'past', 'late'])
    expect(accepted).toEqual(['early'])
  } finally {
    await context.close()
  }
})

test('shows both sales cycles after signing in again and replaces a stale confirmation', async ({ page, browser, baseURL }) => {
  const secondAdmin = '6ac57c04-1717-4570-9451-fa21838ee0cc'
  const detailPath = path + '/' + eventId
  const detailUrl = '/#/admin/events/' + eventId
  const history: SalesDecision[] = [{ eventId, revision: 1, kind: 'STOP', adminSubject: 'former-admin',
    decidedAt: '2027-01-20T11:20:00Z', reason: 'Chờ xác nhận địa điểm' }]
  const revisions: number[] = []
  const firstOpen = 'Địa điểm đã sẵn sàng'
  const secondStop = 'Kiểm tra thiết bị'
  const secondOpen = 'Thiết bị đã sẵn sàng'

  async function openDetail(tab: Page, account: string, actor: string) {
    const token = await mockLogin(tab, account, actor)
    await tab.route('**/api/v1/**', async route => {
      const request = route.request()
      const { pathname } = new URL(request.url())
      expect(request.headers().authorization).toBe('Bearer ' + token)
      if (pathname === '/api/v1/me/avatar') return route.fulfill({ status: 204 })
      if (pathname === '/api/v1/me/capabilities') return route.fulfill({ json: { canAdmin: true, canOrganize: false } })

      const latest = history[history.length - 1]
      if (request.method() === 'POST') {
        const input = request.postDataJSON()
        revisions.push(input.expectedRevision)
        if (input.expectedRevision !== latest.revision) {
          return route.fulfill({ status: 409, json: { code: 'SALES_STATE_CHANGED' } })
        }
        const kind = pathname === detailPath + '/reopen-sales' ? 'REOPEN' : 'STOP'
        const revision = latest.revision + 1
        const decision: SalesDecision = { eventId, revision, kind, adminSubject: actor,
          decidedAt: new Date(Date.parse(latest.decidedAt) + 1000).toISOString(), reason: input.reason }
        history.push(decision)
        return route.fulfill({ status: 201, json: decision })
      }

      expect(pathname).toBe(detailPath)
      const stopped = latest.kind === 'STOP'
      return route.fulfill({ json: { ...event, asOf: latest.decidedAt, revision: latest.revision, history,
        saleStatus: stopped ? 'STOPPED' : 'OPEN', stop: stopped ? { ...latest, stoppedAt: latest.decidedAt } : null,
        sessions: [{ sessionId: 'early', startsAt: '2027-01-20T12:00:00Z', eligibleIfReopened: true,
          saleStatus: stopped ? 'CLOSED' : 'OPEN', available: 18, held: 1, sold: 1 }],
      } })
    })
    await tab.goto(detailUrl)
    await signIn(tab, account)
  }

  const rows = (tab: Page) => tab.getByRole('list', { name: 'Lịch sử bán vé' }).getByRole('listitem')
  const other = await browser.newPage({ baseURL })
  const returning = await browser.newPage({ baseURL })
  try {
    await page.setViewportSize({ width: 360, height: 760 })
    await openDetail(page, 'admin', subject)
    await openDetail(other, 'second-admin', secondAdmin)
    await other.getByRole('button', { name: 'Mở bán lại', exact: true }).click()
    const old = other.getByRole('dialog', { name: 'Xác nhận mở bán lại' })
    await old.getByLabel('Lý do mở bán lại').fill('Lý do ở lần dừng đầu')

    await page.getByRole('button', { name: 'Mở bán lại', exact: true }).click()
    const reopen = page.getByRole('dialog', { name: 'Xác nhận mở bán lại' })
    await reopen.getByLabel('Lý do mở bán lại').fill(firstOpen)
    await reopen.getByRole('button', { name: 'Xác nhận mở bán lại' }).click()
    await expect(rows(page)).toHaveCount(2)
    await expect(rows(page).nth(1)).toContainText(firstOpen)

    await page.getByRole('button', { name: 'Ngừng bán', exact: true }).click()
    const stop = page.getByRole('dialog', { name: 'Xác nhận ngừng bán' })
    await stop.getByLabel('Lý do ngừng bán').fill(secondStop)
    await stop.getByRole('button', { name: 'Xác nhận ngừng bán' }).click()
    await expect(rows(page)).toHaveCount(3)

    await old.getByRole('button', { name: 'Xác nhận mở bán lại' }).click()
    await expect(other.getByRole('status').filter({ hasText: 'Hãy xem lại trước khi xác nhận' })).toBeVisible()
    await expect(old).toBeHidden()
    await expect(rows(other)).toHaveCount(3)
    await expect(rows(other).nth(2)).toContainText(secondStop)
    await other.getByRole('button', { name: 'Mở bán lại', exact: true }).click()
    await expect(old.getByLabel('Lý do mở bán lại')).toHaveValue('')
    await old.getByLabel('Lý do mở bán lại').fill(secondOpen)
    await old.getByRole('button', { name: 'Xác nhận mở bán lại' }).click()
    await expect(rows(other)).toHaveCount(4)
    expect(revisions).toEqual([1, 2, 1, 3])

    await openDetail(returning, 'admin', subject)
    await expect(rows(returning)).toHaveCount(4)
    for (const [index, decision] of history.entries()) {
      const row = rows(returning).nth(index)
      await expect(row.getByText(decision.kind === 'STOP' ? 'Ngừng bán' : 'Mở bán lại', { exact: true })).toBeVisible()
      await expect(row.getByText(decision.adminSubject, { exact: true })).toBeVisible()
      await expect(row.getByText(decision.reason, { exact: true })).toBeVisible()
      await expect(row.locator('time')).toHaveAttribute('datetime', decision.decidedAt)
    }
  } finally {
    await other.close()
    await returning.close()
  }
})

for (const [scenario, late] of [
  ['Lan receives one A01 ticket in time and Minh sees it sold', false],
  ['Minh holds A01 after expiry and Lan’s late charge remains under her old order', true],
] as const) {
  test('after sales reopen, ' + scenario, async ({ page, browser, baseURL }) => {
    const adminPath = path + '/' + eventId
    const oldSession = '/#/events/' + eventId + '/sessions/early'
    const publicPath = '/api/v1/catalog/events'
    const orders = '/api/v1/bookings'
    const lanId = 'lan-original-a01'
    const minhId = 'minh-new-a01'
    const attemptId = 'lan-payment-attempt'
    const ticketId = 'lan-ticket-after-reopen'
    const review = { reference: 'lan-late-after-reopen', reason: 'HOLD_EXPIRED' }
    const startsAt = '2027-01-20T12:00:00Z'
    const lansDeadline = '2027-01-20T11:43:00Z'
    const minhsDeadline = '2027-01-20T11:53:02Z'
    const serverNow = late ? '2027-01-20T11:43:02Z' : '2027-01-20T11:42:00Z'
    const stop = { eventId, adminSubject: subject, stoppedAt: '2027-01-20T11:41:00Z', reason: 'Xác nhận địa điểm' }
    const reason = 'Địa điểm sẵn sàng'
    const decision = { eventId, revision: 2, kind: 'REOPEN', adminSubject: subject, decidedAt: serverNow, reason }
    const a01 = { seatId: 'a01', seatNumber: 'A01', price: '150000.00', currency: 'VND' }
    let reopened = false
    let minhHolds = 0
    let lanStatus: 'PENDING_PAYMENT' | 'CONFIRMED' | 'EXPIRED' = late ? 'EXPIRED' : 'PENDING_PAYMENT'
    let payment: 'PENDING' | 'SUCCESS' | null = late ? 'PENDING' : null

    const adminToken = await mockLogin(page, 'admin', subject)
    await page.route('**/api/v1/**', async route => {
      const request = route.request()
      const { pathname } = new URL(request.url())
      expect(request.headers().authorization).toBe('Bearer ' + adminToken)
      if (pathname === '/api/v1/me/avatar') return route.fulfill({ status: 204 })
      if (pathname === '/api/v1/me/capabilities') return route.fulfill({ json: { canAdmin: true, canOrganize: false } })
      if (pathname === adminPath + '/reopen-sales') {
        expect(request.method()).toBe('POST')
        expect(request.postDataJSON()).toEqual({ reason, expectedRevision: 1 })
        reopened = true
        return route.fulfill({ status: 201, json: decision })
      }
      expect(pathname).toBe(adminPath)
      return route.fulfill({ json: { ...event, asOf: serverNow, revision: reopened ? 2 : 1,
        stop: reopened ? null : stop, saleStatus: reopened ? 'OPEN' : 'STOPPED',
        history: reopened ? [stopHistory(stop), decision] : [stopHistory(stop)],
        sessions: [{ sessionId: 'early', startsAt, saleStatus: reopened ? 'OPEN' : 'CLOSED',
          eligibleIfReopened: true, available: late ? 20 : 19, held: late ? 0 : 1, sold: 0 }],
      } })
    })

    const lan = await browser.newPage({ baseURL })
    const minh = await browser.newPage({ baseURL })
    try {
      const lanToken = await mockLogin(lan, 'lan', '6ac57c04-1717-4570-9451-fa21838ee0ee')
      const minhToken = await mockLogin(minh, 'minh', '6ac57c04-1717-4570-9451-fa21838ee0cc')
      const gone = { code: 'EVENT_SALES_STOPPED' }

      async function customerApi(route: Route) {
        const request = route.request()
        const { pathname } = new URL(request.url())
        if (pathname === publicPath) return route.fulfill({ json: [] })
        if (pathname === publicPath + '/' + eventId) {
          return reopened
            ? route.fulfill({ json: { ...event, sessions: [{ sessionId: 'early', startsAt }] } })
            : route.fulfill({ status: 410, json: gone })
        }
        if (pathname === '/api/v1/catalog/sessions/early/seats') {
          if (!reopened) return route.fulfill({ status: 410, json: gone })
          const status = lanStatus === 'CONFIRMED' ? 'SOLD'
            : lanStatus === 'PENDING_PAYMENT' || minhHolds > 0 ? 'HELD' : 'AVAILABLE'
          return route.fulfill({ json: { sessionId: 'early', saleStatus: 'OPEN', serverNow, seats: [{ ...a01, status }] } })
        }
        const auth = request.headers().authorization
        expect(['Bearer ' + lanToken, 'Bearer ' + minhToken]).toContain(auth)
        const isLan = auth === 'Bearer ' + lanToken
        if (pathname === '/api/v1/me/avatar') return route.fulfill({ status: 204 })
        if (pathname === '/api/v1/me/capabilities') return route.fulfill({ json: { canAdmin: false, canOrganize: false } })
        if (pathname === '/api/v1/sessions/early/holds') {
          expect(auth).toBe('Bearer ' + minhToken)
          expect(request.postDataJSON()).toEqual({ seatId: 'a01', expectedPrice: '150000.00' })
          expect(reopened && late).toBe(true)
          minhHolds++
          return route.fulfill({ status: 201, json: { bookingId: minhId } })
        }

        const [bookingId, resource] = pathname.slice(orders.length + 1).split('/')
        expect(bookingId).toBe(isLan ? lanId : minhId)
        const status = isLan ? lanStatus : 'PENDING_PAYMENT'
        const expiresAt = isLan ? lansDeadline : minhsDeadline
        if (!resource) return route.fulfill({ json: { bookingId, eventId, eventName: workshop,
          eventVisibility: 'PUBLIC', eventSalesStopped: !reopened, sessionId: 'early', startsAt, seatId: a01.seatId,
          seatNumber: a01.seatNumber, bookedPrice: a01.price, currency: 'VND', status, expiresAt, serverNow } })
        if (resource === 'payment-summary') {
          const attempts = isLan && payment ? [{ attemptId, status: payment, amount: 150000, currency: 'VND', expiresAt }] : []
          const tickets = isLan && status === 'CONFIRMED' ? [{ ticketId, seatNumber: a01.seatNumber }] : []
          const reviews = isLan && late && payment === 'SUCCESS' ? [review] : []
          return route.fulfill({ json: { bookingId, bookingStatus: status, expiresAt, attempts, tickets, reviews,
            canRetry: status === 'PENDING_PAYMENT' && attempts.length === 0 } })
        }

        expect(isLan && reopened && !late).toBe(true)
        expect(request.method()).toBe('POST')
        if (pathname === orders + '/' + lanId + '/payments') {
          expect(request.headers()['idempotency-key']).toBeTruthy()
          payment = 'PENDING'
          return route.fulfill({ status: 201, json: { attemptId, status: payment, expiresAt } })
        }
        expect(pathname).toBe(orders + '/' + lanId + '/payments/' + attemptId + '/simulate')
        expect(payment).toBe('PENDING')
        payment = 'SUCCESS'
        lanStatus = 'CONFIRMED'
        return route.fulfill({ status: 204 })
      }

      await lan.route('**/api/v1/**', customerApi)
      await minh.route('**/api/v1/**', customerApi)
      await lan.goto('/#/bookings/' + lanId)
      await signIn(lan, 'lan')
      await expectReceipt(lan, lanId, lansDeadline)
      if (late) await expect(lan.getByText('Chưa có kết quả thanh toán')).toBeVisible()

      await minh.goto('/#/sign-in')
      await signIn(minh, 'minh')
      await expect(minh.getByRole('link', { name: 'Tài khoản của tôi', exact: true })).toBeVisible()
      await minh.goto(oldSession)
      await expect(minh.getByRole('heading', { name: 'Sự kiện đã ngừng bán' })).toBeVisible()

      await page.goto('/#/admin/events/' + eventId)
      await signIn(page, 'admin')
      await page.getByRole('button', { name: 'Mở bán lại', exact: true }).click()
      const dialog = page.getByRole('dialog', { name: 'Xác nhận mở bán lại' })
      await dialog.getByLabel('Lý do mở bán lại').fill(reason)
      await dialog.getByRole('button', { name: 'Xác nhận mở bán lại' }).click()
      await expect(page.getByText('Đã mở bán lại sự kiện.')).toBeVisible()

      await Promise.all([lan.reload(), minh.reload()])
      await expectReceipt(lan, lanId, lansDeadline)
      await expect(minh).toHaveURL(new RegExp(oldSession.slice(1) + '$'))
      if (late) {
        await expect(lan.getByText('0 vé')).toBeVisible()
        await expect(lan.getByRole('link', { name: 'Quay lại chọn ghế' })).toHaveAttribute('href', oldSession.slice(1))
        await minh.getByRole('checkbox', { name: /A01.*Còn trống/ }).check()
        await minh.getByRole('button', { name: 'Giữ ghế', exact: true }).click()
        await expectReceipt(minh, minhId, minhsDeadline)

        payment = 'SUCCESS'
        await lan.getByRole('button', { name: 'Cập nhật kết quả' }).click()
        await expect(lan.getByText(review.reference)).toBeVisible()
        await expect(lan.getByText('Đang đối soát')).toBeVisible()
        await expect(lan.getByText('Đã nhận thanh toán sau giờ giữ ghế')).toBeVisible()
        await expect(lan.getByText('Đơn hết hạn')).toBeVisible()
        await expect(lan.getByText('0 vé')).toBeVisible()
        await expect(lan.getByRole('region', { name: 'Vé của bạn' })).toHaveCount(0)
        await minh.reload()
        await expectReceipt(minh, minhId, minhsDeadline)
        await expect(minh.getByRole('timer')).toBeVisible()
        expect(minhHolds).toBe(1)
      } else {
        await expect(minh.getByRole('checkbox', { name: /A01.*Đang được giữ/ })).toBeDisabled()
        await lan.getByRole('button', { name: 'Thanh toán thử', exact: true }).click()
        const tickets = lan.getByRole('region', { name: 'Vé của bạn' })
        await expect(tickets.getByText(ticketId, { exact: true })).toBeVisible()
        await expect(tickets.getByRole('listitem')).toHaveCount(1)
        await expectReceipt(lan, lanId, lansDeadline)
        await minh.reload()
        await expect(minh.getByRole('checkbox', { name: /A01.*Đã bán/ })).toBeDisabled()
        expect(minhHolds).toBe(0)
      }
    } finally {
      await lan.close()
      await minh.close()
    }
  })
}

async function expectReceipt(page: Page, bookingId: string, expiresAt: string) {
  await expect(page.getByText(bookingId, { exact: true })).toBeVisible()
  await expect(page.getByText(/150\.000\s+VND/)).toBeVisible()
  await expect(page.locator('time[datetime="' + expiresAt + '"]')).toBeVisible()
}

test('admin previews, replaces and confirms removal of an event cover', async ({ page }) => {
  const token = await mockLogin(page, 'admin', subject)
  const detail = path + '/' + eventId
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j3ioAAAAASUVORK5CYII=', 'base64')
  let version: string | null = 'original'
  const writes: string[] = []
  await page.route('**/api/v1/**', async route => {
    const req = route.request()
    const url = new URL(req.url())
    expect(req.headers().authorization).toBe('Bearer ' + token)
    if (url.pathname === '/api/v1/me/avatar') return route.fulfill({ status: 204 })
    if (url.pathname === '/api/v1/me/capabilities') return route.fulfill({ json: { canAdmin: true } })
    if (url.pathname === detail) return route.fulfill({ json: {
      ...event, cover: { version, imageUrl: null }, asOf: '2027-01-20T11:30:00Z',
      stop: null, history: [], revision: 0, sessions: [{ sessionId: 'early', startsAt: '2027-01-20T12:00:00Z',
        available: 18, held: 1, sold: 1, saleStatus: 'OPEN', eligibleIfReopened: true }],
    } })
    expect(url.pathname).toBe(detail + '/cover')
    if (req.method() === 'GET') {
      expect(url.searchParams.get('v')).toBe(version)
      return route.fulfill({ path: 'src/assets/ceramic.webp', contentType: 'image/webp' })
    }
    expect(req.headers()['if-match']).toBe('"' + (version ?? 'none') + '"')
    writes.push(req.method())
    if (req.method() === 'PUT') {
      expect(req.postDataBuffer()).toEqual(png)
      version = 'updated'
      return route.fulfill({ json: { version, imageUrl: '/saved.png' } })
    }
    version = null
    return route.fulfill({ status: 204 })
  })
  await page.goto('/#/admin/events/' + eventId)
  await signIn(page, 'admin')
  const image = page.getByAltText('Ảnh bìa đã lưu')
  await expect(image).toBeVisible()
  await image.evaluate(img => (img as HTMLImageElement).decode())
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const capture = async (state: string) => {
    for (const width of [360, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await page.evaluate(() => document.fonts.ready)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      if (process.env.COVER_SHOTS) {
        await page.screenshot({ path: process.env.COVER_SHOTS + '/' + state + '-' + width + '.png',
          fullPage: state !== 'confirm', animations: 'disabled' })
      }
    }
  }
  await capture('cover')
  const chooser = page.waitForEvent('filechooser')
  await button('Thay ảnh').click()
  await (await chooser).setFiles({ name: 'poster.png', mimeType: 'image/png', buffer: png })
  await expect(page.getByAltText('Xem trước ảnh mới')).toBeVisible()
  expect(writes).toEqual([])
  await button('Lưu ảnh').click()
  await expect(page.getByText('Đã lưu ảnh bìa.')).toBeVisible()
  await expect(image).toBeVisible()
  await button('Gỡ ảnh').click()
  await expect(button('Giữ ảnh')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(button('Gỡ ảnh')).toBeFocused()
  expect(writes).toEqual(['PUT'])
  await button('Gỡ ảnh').click()
  await capture('confirm')
  await button('Xác nhận gỡ').click()
  await expect(button('Thêm ảnh')).toBeFocused()
  await expect(image).toHaveCount(0)
  await page.reload()
  await expect(button('Thêm ảnh')).toBeVisible()
  await capture('empty')
  await page.getByLabel('Chọn ảnh bìa').setInputFiles({ name: 'new.png', mimeType: 'image/png', buffer: png })
  await button('Lưu ảnh').click()
  await expect(image).toBeVisible()
  expect(writes).toEqual(['PUT', 'DELETE', 'PUT'])
})
