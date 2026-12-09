import { expect, test, type Page, type Route } from '@playwright/test'

const eventId = '6ac57c04-1717-4570-9451-fa21838ee0dd'
const subject = '6ac57c04-1717-4570-9451-fa21838ee0aa'
const workshop = 'Workshop in tranh nổi'
const path = '/api/v1/admin/events'
const event = {
  eventId, name: workshop, saleStatus: 'OPEN',
  organizer: { subject: '6ac57c04-1717-4570-9451-fa21838ee0bb', displayName: 'Mai' },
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
    if (url.pathname === '/api/v1/me/capabilities') return route.fulfill({ json: { canAdmin: true, canOrganize: false } })
    if (url.pathname === path) {
      const query = url.searchParams.get('q')
      return route.fulfill({ json: !query || query === eventId ? [event] : [] })
    }
    expect(url.pathname).toBe(path + '/' + eventId)
    return route.fulfill({ json: {
      ...event, asOf: '2027-01-20T11:30:00Z', stop: null,
      sessions: [{ sessionId: 'early', startsAt: '2027-01-20T12:00:00Z', saleStatus: 'OPEN',
        available: 18, held: 1, sold: 1 }],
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
    if (pathname === '/api/v1/me/capabilities') return route.fulfill({ json: { canAdmin: true, canOrganize: false } })
    if (pathname === detailPath + '/stop-sales') {
      expect(request.method()).toBe('POST')
      expect(request.postDataJSON()).toEqual({ reason: decision.reason })
      posts++
      return route.fulfill({ status: 201, json: decision })
    }
    expect(pathname).toBe(detailPath)
    return route.fulfill({ json: {
      ...event, asOf: decision.stoppedAt, stop: posts ? decision : null,
      saleStatus: posts ? 'STOPPED' : 'OPEN',
      sessions: [{ sessionId: 'early', startsAt, saleStatus: posts ? 'CLOSED' : 'OPEN',
        available: 20, held: 0, sold: 0 }],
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
    await expect(customer.getByRole('button', { name: 'Đăng xuất' })).toBeVisible()
    await customer.goto(oldUrl)
    await customer.getByRole('radio', { name: /A01/ }).check()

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
    await expect(page.getByRole('heading', { name: 'Lịch sử ngừng bán' })).toBeFocused()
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
    if (pathname === '/api/v1/me/capabilities') return route.fulfill({ json: { canAdmin: true, canOrganize: false } })
    if (pathname === detailPath + '/stop-sales') {
      expect(request.method()).toBe('POST')
      expect(request.postDataJSON()).toEqual({ reason: decision.reason })
      stopped = true
      return route.fulfill({ status: 201, json: decision })
    }
    expect(pathname).toBe(detailPath)
    return route.fulfill({ json: {
      ...event, asOf: decision.stoppedAt, stop: stopped ? decision : null,
      saleStatus: stopped ? 'STOPPED' : 'OPEN',
      sessions: [hold, old].map(order => ({ sessionId: order.sessionId, startsAt: order.startsAt,
        saleStatus: stopped ? 'CLOSED' : 'OPEN', available: 19,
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
    await expect(page.getByRole('heading', { name: 'Lịch sử ngừng bán' })).toBeVisible()

    await lan.reload()
    await pay.click()
    await expect(tickets.getByText(newTicket, { exact: true })).toBeVisible()
    await expect(tickets.getByRole('listitem')).toHaveCount(1)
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
