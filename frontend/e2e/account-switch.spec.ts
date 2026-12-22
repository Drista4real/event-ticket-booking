import { expect, test, type Page, type Route } from '@playwright/test'

const lan = { id: '00000000-0000-4000-8000-000000000001', email: 'lan@example.test' }
const minh = { id: '00000000-0000-4000-8000-000000000002', email: 'minh@example.test' }
const order = '10000000-0000-4000-8000-000000000001'
const minhOrder = '10000000-0000-4000-8000-000000000002'
const ticketId = 'lan-ticket-a01'
const listPath = '/api/v1/bookings'
const detailPath = listPath + '/' + order
const expiry = '2030-12-01T11:10:00Z'
const early = {bookingId: order, eventName: 'Đêm nhạc của Lan', sessionId: 'early',
  startsAt: '2030-12-01T12:00:00Z', seatId: 'a01', seatNumber: 'A01', bookedPrice: '150000.50',
  currency: 'VND', expiresAt: expiry, status: 'CONFIRMED', ticketCount: 1}
const minhs = { ...early, bookingId: minhOrder, seatId: 'a02', seatNumber: 'A02',
  eventName: 'Suất của Minh', status: 'PENDING_PAYMENT', ticketCount: 0 }
const expired = { ...early, bookingId: '10000000-0000-4000-8000-000000000003',
  eventName: 'Suất cũ', status: 'EXPIRED', ticketCount: 0 }
const expiredPath = listPath + '/' + expired.bookingId
const expiredAttempt = 'pending-' + '0123456789'.repeat(8)

const encode = (data: unknown) => Buffer.from(JSON.stringify(data)).toString('base64url')
function token(user: typeof lan, expires: number) {
  return [encode({ alg: 'HS256', typ: 'JWT' }), encode({ sub: user.id, exp: expires, role: 'authenticated' }), 'dGVzdA'].join('.')
}

async function setup(page: Page) {
  const expires = Math.floor(Date.now() / 1000) + 3600
  const lanToken = token(lan, expires)
  const minhToken = token(minh, expires)
  const state = { rejectLanList: false, deferLanList: false, pendingList: false, releaseList: () => {},
    detailTokens: [] as string[], summaryTokens: [] as string[] }

  await page.route('http://127.0.0.1:54321/auth/v1/**', async route => {
    if (route.request().url().includes('/logout')) return route.fulfill({ status: 204 })
    const credentials = route.request().postDataJSON()
    const user = [lan, minh].find(candidate => candidate.email === credentials.email)
    if (!user || credentials.password !== 'test-password') return route.fulfill({ status: 400 })
    return route.fulfill({ json: { token_type: 'bearer', access_token: token(user, expires), refresh_token: 'local-refresh',
      expires_in: 3600, expires_at: expires, user: { ...user, aud: 'authenticated', role: 'authenticated',
        app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } } })
  })

  await page.route('**/api/v1/**', async (route: Route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/v1/catalog/events') return route.fulfill({ json: [] })
    const auth = route.request().headers().authorization ?? ''
    const identity = auth === 'Bearer ' + lanToken ? 'lan' : auth === 'Bearer ' + minhToken ? 'minh' : ''
    if (!identity) return route.fulfill({ status: 401 })
    if (path === listPath) {
      if (identity === 'minh') return route.fulfill({ json: [minhs] })
      if (state.rejectLanList) return route.fulfill({ status: 401 })
      if (state.deferLanList && !state.pendingList) {
        await new Promise<void>(resolve => {
          state.releaseList = resolve
          state.pendingList = true
        })
      }
      return route.fulfill({ json: [early, expired] })
    }
    if (path === detailPath || path === expiredPath) {
      state.detailTokens.push(identity)
      const order = path === detailPath ? early : expired
      return identity === 'lan'
        ? route.fulfill({ json: {...order, serverNow: '2030-12-01T11:11:00Z'} })
        : route.fulfill({ status: 404 })
    }
    if (path === expiredPath + '/payment-summary' && identity === 'lan') {
      return route.fulfill({json: {
        bookingId: expired.bookingId, bookingStatus: 'EXPIRED', expiresAt: expiry, canRetry: false,
        attempts: [{attemptId: expiredAttempt, status: 'PENDING'}], tickets: [], reviews: [],
      }})
    }
    if (path === detailPath + '/payment-summary') {
      state.summaryTokens.push(identity)
      if (identity === 'minh') return route.fulfill({ status: 404 })
      return route.fulfill({ json: {
        bookingId: order, bookingStatus: 'CONFIRMED', expiresAt: expiry, canRetry: false,
        attempts: [{attemptId: 'lan-attempt', amount: 150000.50, currency: 'VND', status: 'SUCCESS', expiresAt: expiry}],
        tickets: [{ticketId, sessionId: 'early', seatId: 'a01', seatNumber: 'A01'}],
        reviews: [], reviewReferences: [],
      } })
    }
    return route.fulfill({ status: 404 })
  })
  return state
}

async function signIn(page: Page, customer: typeof lan) {
  await page.getByRole('link', {name: 'Đăng nhập', exact: true}).click()
  await page.getByLabel('Email').fill(customer.email)
  await page.getByLabel('Mật khẩu', {exact: true}).fill('test-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Tài khoản của tôi', exact: true })).toBeVisible()
}

const historyLink = (page: Page) => page.getByRole('link', {name: 'Đơn của tôi', exact: true})
const lanBooking = (page: Page) => page.getByRole('link', {name: /^Xem vé.*Đêm nhạc của Lan.*A01/})

test('Lan can find the same ticket and expired order after session expiry and clearing browser state', async ({ page }) => {
  const state = await setup(page)
  await page.setViewportSize({width: 360, height: 820})
  await page.goto('/')
  await signIn(page, lan)
  await historyLink(page).click()
  await lanBooking(page).click()
  const tickets = page.getByRole('region', {name: 'Vé của bạn'})
  await expect(tickets.getByText(ticketId, {exact: true})).toBeVisible()
  await expect(tickets.getByText('A01', {exact: true})).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  state.rejectLanList = true
  await page.getByRole('link', {name: 'Xem đơn của tôi', exact: true}).click()
  await expect(page.getByText(/Phiên đăng nhập đã hết hạn/)).toBeVisible()
  await expect(page.getByLabel('Email')).toBeVisible()

  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear() })
  await page.goto('/')
  state.rejectLanList = false
  await signIn(page, lan)
  await historyLink(page).click()
  await expect(page.getByRole('heading', { name: 'Đơn của tôi' })).toBeVisible()
  await expect(page.getByText('1 vé', {exact: true})).toBeVisible()
  await expect(page.getByText(/19:00/).first()).toBeVisible()
  const oldOrder = page.getByRole('article', {name: 'Suất cũ'})
  await expect(oldOrder.getByText('Đơn hết hạn', {exact: true})).toBeVisible()
  const openExpired = oldOrder.getByRole('link', {name: /^Xem đơn.*Suất cũ/})
  expect(await openExpired.evaluate(link => link.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
  await openExpired.click()
  await expect(page.getByText('Chưa có kết quả thanh toán', {exact: true})).toBeVisible()
  await expect(page.getByText(expiredAttempt, {exact: true})).toBeVisible()
  await expect(page.getByText('Đơn hết hạn', {exact: true})).toBeVisible()
  await expect(page.getByText('0 vé', {exact: true})).toBeVisible()
  await expect(page.getByRole('button', {name: /thanh toán thử|thử thanh toán lại/i})).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  await historyLink(page).click()
  await lanBooking(page).click()
  await expect(tickets.getByText(ticketId, {exact: true})).toBeVisible()
  await page.reload()
  await expect(page.getByText(ticketId, {exact: true})).toBeVisible()
})

test('Minh sees zero of Lan’s orders, including after Back, opening the old link and a late response', async ({ page }) => {
  // Model a response that cannot be canceled by transport. The app must still discard it.
  await page.addInitScript(path => {
    const originalFetch = window.fetch.bind(window)
    window.fetch = (input, init) => typeof input === 'string' && input === path
      ? originalFetch(input, { ...init, signal: undefined }) : originalFetch(input, init)
  }, listPath)
  const state = await setup(page)
  await page.goto('/')
  await signIn(page, lan)
  await historyLink(page).click()
  await lanBooking(page).click()
  await expect(page.getByText(ticketId, {exact: true})).toBeVisible()
  const lanUrl = page.url()

  state.deferLanList = true
  await historyLink(page).click()
  await expect.poll(() => state.pendingList).toBe(true)
  await page.getByRole('link', { name: 'Tài khoản của tôi' }).click()
  await page.getByRole('button', {name: 'Đăng xuất'}).click()
  await expect(page.getByRole('link', {name: 'Đăng nhập', exact: true})).toBeVisible()
  await signIn(page, minh)
  await historyLink(page).click()
  await expect(page.getByRole('link', {name: /Suất của Minh.*A02/})).toBeVisible()
  const lateResponse = page.waitForResponse(response => new URL(response.url()).pathname === listPath)
  state.releaseList()
  await (await lateResponse).finished()
  await expect(lanBooking(page)).toHaveCount(0)

  await page.goto(lanUrl)
  await expect(page.getByText('Không tìm thấy đơn giữ ghế.', {exact: true})).toBeVisible()
  await expect(page.getByText(ticketId, {exact: true})).toHaveCount(0)
  await historyLink(page).click()
  await expect(page.getByRole('link', {name: /Suất của Minh.*A02/})).toBeVisible()
  await page.goBack()
  await expect(page.getByText('Không tìm thấy đơn giữ ghế.', {exact: true})).toBeVisible()
  await expect(page.getByText('Đêm nhạc của Lan', {exact: true})).toHaveCount(0)
  await expect(page.getByText('lan-attempt', {exact: true})).toHaveCount(0)
  expect(state.detailTokens.filter(identity => identity === 'minh').length).toBeGreaterThanOrEqual(2)
  expect(state.summaryTokens).toEqual(['lan'])
})
