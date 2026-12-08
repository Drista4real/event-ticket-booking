import { test, expect, type Page } from '@playwright/test'

const id = '00000000-0000-4000-8000-000000000001'
const email = 'lan@example.test'
const startsAt = '2027-01-20T12:00:00Z'
const cards = [
  {eventId: 'workshop', name: 'Workshop làm gốm', priceFrom: '150000.00', nextStartsAt: startsAt, imageUrl: '/broken-cover.jpg'},
  {eventId: 'concert', name: 'Đêm nhạc Ánh Dương', priceFrom: '250000.00', nextStartsAt: startsAt, imageUrl: null},
  {eventId: 'talk', name: 'Hội thảo Thiết kế đô thị', priceFrom: null, nextStartsAt: '2027-01-21T12:00:00Z', imageUrl: null},
]
const sessions = [{sessionId: 'early', startsAt}, {sessionId: 'late', startsAt: '2027-01-20T14:00:00Z'}]

function inventory(sessionId: string, status: 'AVAILABLE' | 'SOLD' = 'AVAILABLE') {
  return { sessionId, saleStatus: 'OPEN', serverNow: '2027-01-20T10:00:00Z',
    seats: [{seatId: 's1', seatNumber: 'A01', price: '150000.00', currency: 'VND', status}] }
}

async function stubAuth(page: Page) {
  const expires = Math.floor(Date.now() / 1000) + 3600
  const encode = (data: unknown) => Buffer.from(JSON.stringify(data)).toString('base64url')
  const token = [encode({ alg: 'HS256', typ: 'JWT' }), encode({ sub: id, exp: expires, role: 'authenticated' }), 'dGVzdA'].join('.')
  await page.route('http://127.0.0.1:54321/auth/v1/**', async route => {
    if (route.request().url().includes('/logout')) return route.fulfill({status: 204})
    const credentials = route.request().postDataJSON()
    if (credentials.email !== email || credentials.password !== 'test-password') {
      return route.fulfill({status: 400, json: { error: 'invalid_grant', error_description: 'Invalid credentials' }})
    }
    return route.fulfill({ json: { token_type: 'bearer', access_token: token, refresh_token: 'local-refresh',
      expires_in: 3600, expires_at: expires, user: {id, email, aud: 'authenticated', role: 'authenticated',
        app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString()} } })
  })
  return token
}

async function signIn(page: Page, password = 'test-password') {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Mật khẩu').fill(password)
  await page.getByRole('button', {name:'Đăng nhập', exact: true}).click()
}

async function stubCatalog(page: Page) {
  await page.route('**/broken-cover.jpg', route => route.fulfill({status: 404}))
  await page.route('**/api/v1/catalog/**', route => {
    expect(route.request().headers().authorization).toBeUndefined()
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/events')) return route.fulfill({json: cards})
    if (path.endsWith('/events/workshop')) return route.fulfill({json: {...cards[0], sessions}})
    if (path.endsWith('/events/talk')) return route.fulfill({json: {...cards[2], sessions: []}})
    return route.fulfill({json: path.includes('/early/') ? inventory('early') : inventory('late', 'SOLD')})
  })
}

test('a guest finds an event and reads the correct seats without signing in', async ({ page, browser, baseURL }) => {
  await page.setViewportSize({width: 360, height: 820})
  await stubCatalog(page)
  await page.goto('/')
  await expect(page.getByRole('heading', {name:'Sự kiện sắp tới'})).toBeVisible()
  const workshop = page.getByRole('link', {name:/Workshop làm gốm/})
  await expect(workshop.locator('img')).toHaveCount(0)
  await expect(page.getByRole('link', {name:/Đêm nhạc Ánh Dương/})).toBeVisible()
  await expect(page.getByText('Tranh ghế')).toHaveCount(0)
  await page.getByRole('link', {name:/Hội thảo Thiết kế đô thị/}).click()
  await expect(page.getByText('Sự kiện này chưa có suất mở bán.')).toBeVisible()
  await page.goBack()
  await workshop.click()
  await page.getByRole('radio', {name:/19:00/}).check()
  const available = page.getByRole('radio', {name:/A01.*Còn trống/})
  await available.check()
  await page.getByRole('radio', {name:/21:00/}).check()
  await expect(page.getByText('Suất diễn đã kín chỗ.')).toBeVisible()
  await expect(page.getByRole('radio', {name:/A01.*Đã bán/})).toBeDisabled()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  await page.getByRole('radio', {name:/19:00/}).check()
  await available.check()
  expect(await available.locator('..').evaluate(node => node.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
  const holds: string[] = []
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().endsWith('/holds')) holds.push(request.url())
  })
  await page.getByRole('button', {name:'Giữ ghế', exact: true}).click()
  await expect(page.getByLabel('Email')).toBeVisible()
  expect(holds).toEqual([])

  const secondGuest = await browser.newContext({baseURL})
  try {
    const visitor = await secondGuest.newPage()
    await stubCatalog(visitor)
    await visitor.goto('/')
    await visitor.getByRole('link', {name:/Workshop làm gốm/}).click()
    await visitor.getByRole('radio', {name:/21:00/}).check()
    await expect(visitor.getByRole('radio', {name:/A01.*Đã bán/})).toBeDisabled()
    await expect(visitor.getByRole('link', {name:'Đăng nhập', exact: true})).toBeVisible()
  } finally {
    await secondGuest.close()
  }
})

test('public browsing survives signing out and an expired private session', async ({ page }) => {
  const token = await stubAuth(page)
  await page.route('**/api/v1/catalog/events', route => {
    expect(route.request().headers().authorization).toBeUndefined()
    return route.fulfill({json: cards})
  })
  await page.route('**/api/v1/bookings', route => {
    expect(route.request().headers().authorization).toBe('Bearer ' + token)
    return route.fulfill({status: 401})
  })
  await page.goto('/')
  await page.getByRole('link', {name:'Đăng nhập', exact: true}).click()
  await signIn(page, 'wrong-password')
  await expect(page.getByRole('alert')).toBeVisible()
  await signIn(page)
  await expect(page.getByRole('button', {name:'Đăng xuất'})).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', {name:'Đăng xuất'})).toBeVisible()
  await page.getByRole('button', {name:'Đăng xuất'}).click()
  await expect(page.getByRole('heading', {name:'Sự kiện sắp tới'})).toBeVisible()
  await page.getByRole('link', {name:'Đăng nhập', exact: true}).click()
  await signIn(page)
  await page.getByRole('link', {name:'Đơn/vé của tôi'}).click()
  await expect(page.getByLabel('Email')).toBeVisible()
  await expect(page.getByText(/Phiên đăng nhập đã hết hạn/)).toBeVisible()
  await page.getByRole('link', {name:'Đặt vé', exact: true}).click()
  await expect(page.getByRole('heading', {name:'Sự kiện sắp tới'})).toBeVisible()
})

test('an authenticated demo link loads only its fixture and keeps it out of the homepage', async ({ page }) => {
  const token = await stubAuth(page)
  let demoReads = 0
  await page.route('**/api/v1/catalog/events', route => route.fulfill({json: cards}))
  await page.route('**/api/v1/demo/catalog/**', route => {
    demoReads++
    expect(route.request().headers().authorization).toBe('Bearer ' + token)
    const path = new URL(route.request().url()).pathname
    return path.endsWith('/events/fixture')
      ? route.fulfill({json: {...cards[0], eventId: 'fixture', name: 'Demo · Tranh ghế', sessions}})
      : route.fulfill({json: inventory('early')})
  })
  await page.goto('/#/demo/events/fixture')
  await expect(page.getByLabel('Email')).toBeVisible()
  expect(demoReads).toBe(0)
  await signIn(page)
  await expect(page.getByRole('heading', {name:'Demo · Tranh ghế'})).toBeVisible()
  await page.getByRole('radio', {name:/19:00/}).check()
  await expect(page.getByRole('radio', {name:/A01/})).toBeEnabled()
  expect(demoReads).toBe(2)
  await page.getByRole('link', {name:'Đặt vé', exact: true}).click()
  await expect(page.getByRole('heading', {name:'Sự kiện sắp tới'})).toBeVisible()
  await expect(page.getByText('Demo · Tranh ghế')).toHaveCount(0)
})
