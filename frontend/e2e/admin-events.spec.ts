import { expect, test, type Page } from '@playwright/test'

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
