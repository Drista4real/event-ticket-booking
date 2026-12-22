import { test, expect, type Locator, type Page } from '@playwright/test'

const id = '00000000-0000-4000-8000-000000000001'
const email = 'lan@example.test'
const startsAt = '2027-01-20T12:00:00Z'
const cards = [
  {eventId: 'workshop', name: 'Workshop làm gốm', priceFrom: '150000.00', nextStartsAt: startsAt, imageUrl: '/broken-cover.jpg'},
  {eventId: 'concert', name: 'Đêm nhạc Ánh Dương', priceFrom: '250000.00', nextStartsAt: startsAt, imageUrl: null},
  {eventId: 'talk', name: 'Hội thảo Thiết kế đô thị', priceFrom: null, nextStartsAt: '2027-01-21T12:00:00Z', imageUrl: null},
]
const sessions = [{sessionId: 'early', startsAt}, {sessionId: 'late', startsAt: '2027-01-20T14:00:00Z'}]

function inventory(sessionId: string, status: 'AVAILABLE' | 'HELD' | 'SOLD' = 'AVAILABLE') {
  return { sessionId, saleStatus: 'OPEN', serverNow: '2027-01-20T10:00:00Z',
    seats: [{seatId: 's1', seatNumber: 'A01', price: '150000.00', currency: 'VND', status}] }
}

async function stubAuth(page: Page, guest = {id, email}) {
  const expires = Math.floor(Date.now() / 1000) + 3600
  const encode = (data: unknown) => Buffer.from(JSON.stringify(data)).toString('base64url')
  const token = [encode({ alg: 'HS256', typ: 'JWT' }), encode({ sub: guest.id, exp: expires, role: 'authenticated' }), 'dGVzdA'].join('.')
  await page.route('http://127.0.0.1:54321/auth/v1/**', async route => {
    if (route.request().url().includes('/logout')) return route.fulfill({status: 204})
    const credentials = route.request().postDataJSON()
    if (credentials.email !== guest.email || credentials.password !== 'test-password') {
      return route.fulfill({status: 400, json: { error: 'invalid_grant', error_description: 'Invalid credentials' }})
    }
    return route.fulfill({ json: { token_type: 'bearer', access_token: token, refresh_token: 'local-refresh',
      expires_in: 3600, expires_at: expires, user: {...guest, aud: 'authenticated', role: 'authenticated',
        app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString()} } })
  })
  return token
}

async function signIn(page: Page, password = 'test-password', address = email) {
  await page.getByLabel('Email').fill(address)
  await page.getByLabel('Mật khẩu', {exact: true}).fill(password)
  await page.getByRole('button', {name:'Đăng nhập', exact: true}).click()
}

async function stubCatalog(page: Page, earlyInventory = () => inventory('early')) {
  await page.route('**/broken-cover.jpg', route => route.fulfill({status: 404}))
  await page.route('**/api/v1/catalog/**', route => {
    expect(route.request().headers().authorization).toBeUndefined()
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/events')) return route.fulfill({json: cards})
    if (path.endsWith('/events/workshop')) return route.fulfill({json: {...cards[0], sessions}})
    if (path.endsWith('/events/talk')) return route.fulfill({json: {...cards[2], sessions: []}})
    return route.fulfill({json: path.includes('/early/') ? earlyInventory() : inventory('late', 'SOLD')})
  })
}

async function stubPurchase(page: Page) {
  await stubAuth(page)
  await stubCatalog(page, () => {
    const open = inventory('early')
    return {...open, seats: [
      open.seats[0],
      {...open.seats[0], seatId:'s2', seatNumber:'A02', status:'HELD' as const},
      {...open.seats[0], seatId:'s3', seatNumber:'A03', status:'SOLD' as const},
    ]}
  })
  const bookingId = '00000000-0000-4000-8000-000000000101'
  const ticketId = '00000000-0000-4000-8000-000000000102'
  const expiresAt = '2027-01-20T10:03:00Z'
  const order = { bookingId, sessionId:'early', seatId:'s1', seatNumber:'A01', eventName:cards[0].name,
    startsAt, bookedPrice:'150000.00', currency:'VND', expiresAt, serverNow:'2027-01-20T10:00:00Z' }
  let paid = false
  const details = () => ({...order, status: paid ? 'CONFIRMED' : 'PENDING_PAYMENT', ticketCount: paid ? 1 : 0})
  await page.route('**/api/v1/sessions/early/holds', route => {
    expect(route.request().postDataJSON()).toEqual({seatId:'s1', expectedPrice:'150000.00'})
    return route.fulfill({status:201, json:details()})
  })
  const path = '**/api/v1/bookings/' + bookingId
  await page.route('**/api/v1/bookings', route => route.fulfill({json:[details()]}))
  await page.route(path, route => route.fulfill({json:details()}))
  await page.route(path + '/payment-summary', route => route.fulfill({json:{
    bookingId, bookingStatus:details().status, expiresAt, canRetry:!paid, reviews:[],
    attempts:paid ? [{attemptId:'first-payment', status:'SUCCESS'}] : [],
    tickets:paid ? [{ticketId, seatNumber:'A01'}] : [],
  }}))
  await page.route(path + '/payments', route =>
    route.fulfill({status:201, json:{attemptId:'first-payment', status:'PENDING'}}))
  await page.route(path + '/payments/first-payment/simulate', route => {
    paid = true
    return route.fulfill({status:204})
  })
  return {bookingId, ticketId}
}

async function tabTo(page: Page, target: Locator, focusRing = target) {
  await expect(target).toBeVisible()
  await expect(target).toBeEnabled()
  for (let step = 0; step < 24; step++) {
    if (await target.evaluate(element => element === document.activeElement && element.matches(':focus-visible'))) {
      await expect(focusRing).not.toHaveCSS('outline-style', 'none')
      return
    }
    await page.keyboard.press('Tab')
  }
  await expect(target).toBeFocused()
  await expect(focusRing).not.toHaveCSS('outline-style', 'none')
}

test('booking guide illustrates the same journey from search to a confirmed ticket', async ({ page }) => {
  await stubCatalog(page)
  await page.goto('/')
  const guide = page.locator('#guide')
  const preview = guide.getByRole('img')
  await expect(preview).toHaveAccessibleName(/bước 1.*làm gốm/)
  await expect(preview).toContainText('Workshop làm gốm')
  await guide.getByRole('button', {name:/Chọn suất/}).click()
  await expect(preview).toHaveAccessibleName(/bước 2.*19:00.*A01/)
  await expect(preview.locator('.chosen')).toHaveText(['19:00', 'A01'])
  await expect(preview).toContainText('Giữ ghế')
  await guide.getByRole('button', {name:/Nhận vé điện tử/}).press('Enter')
  await expect(preview).toHaveAccessibleName(/bước 3.*Đơn của tôi.*Xem vé/)
  await expect(preview).toContainText('19:00 · Ghế A01')
  await expect(preview).toContainText('Đã xác nhận')
  await guide.getByRole('button', {name:/Khám phá sự kiện/}).press('Space')
  await expect(preview).toHaveAccessibleName(/bước 1/)
})

test('sparse event details keep the edition, save state and explicit session choice', async ({page}) => {
  await stubCatalog(page)
  const name = cards[0].name + ' · Demo tháng 1'
  await page.route('**/api/v1/catalog/events/workshop', r => r.fulfill({json:{...cards[0], name, sessions}}))
  await page.goto('/')
  await page.getByRole('link', {name:/Workshop làm gốm/}).click()
  await expect(page.getByRole('heading', {level:1, name, exact:true})).toBeVisible()
  await expect(page.getByText('Demo tháng 1')).toBeVisible()
  await expect(page.locator('.event-detail .cover')).toHaveAttribute('data-art', 'ceramic')
  const save = page.getByRole('button', {name:'Lưu sự kiện'})
  await save.click()
  await page.reload()
  await expect(save).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText(/Chọn giờ tham dự để xem/)).toBeVisible()
  await expect(page.getByRole('radio', {checked:true})).toHaveCount(0)
  await page.getByRole('radio', {name:/19:00/}).click()
  await expect(page.getByRole('radio', {name:/A01/})).toBeEnabled()
  await page.getByRole('radio', {name:/21:00/}).click()
  await expect(page.getByText('Suất diễn đã kín chỗ.')).toBeVisible()
  await expect(page.getByRole('radio', {name:/A01/})).toBeDisabled()
})

for (const [layout, viewport] of [
  ['mobile', {width:360, height:820}],
  ['desktop keyboard', {width:1280, height:800}],
] as const) {
  test('six booking screens fit and are operable at ' + layout, async ({page}) => {
    const mobile = layout === 'mobile'
    await page.setViewportSize(viewport)
    const {bookingId, ticketId} = await stubPurchase(page)
    const activate = async (target: Locator, key = 'Enter') => {
      if (mobile) await target.click()
      else {
        await tabTo(page, target)
        await page.keyboard.press(key)
      }
    }
    const screen = async (name: string, primary: Locator) => {
      await expect(page.getByRole('heading', {level:1, name, exact:true})).toBeVisible()
      await expect(primary).toBeVisible()
      if (mobile) {
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)
        const size = await primary.boundingBox()
        expect(size?.width).toBeGreaterThanOrEqual(44)
        expect(size?.height).toBeGreaterThanOrEqual(44)
      }
    }

    await page.goto('/')
    const event = page.getByRole('link', {name:/Workshop làm gốm/})
    await screen('Sự kiện sắp tới', event)
    await activate(event)
    const session = page.getByRole('radio', {name:/19:00/})
    await screen(cards[0].name, session.locator('..'))
    await activate(session, 'Space')
    const a01 = page.getByRole('radio', {name:/A01.*150\.000\s+VND.*Còn trống/})
    await expect(page.getByRole('radio', {name:/A02.*Đang được giữ/})).toBeDisabled()
    await expect(page.getByRole('radio', {name:/A03.*Đã bán/})).toBeDisabled()
    await activate(a01, 'Space')
    const hold = page.getByRole('button', {name:'Giữ ghế', exact:true})
    await screen(cards[0].name, hold)
    await activate(hold)

    const emailField = page.getByLabel('Email', {exact:true})
    const password = page.getByLabel('Mật khẩu', {exact:true})
    const visibility = page.getByRole('button', {name:'Hiện mật khẩu', exact:true})
    const submit = page.getByRole('button', {name:'Đăng nhập', exact:true})
    await screen('Đăng nhập để giữ ghế', submit)
    if (mobile) {
      await page.setViewportSize({width:360, height:420})
      await emailField.fill(email)
      await password.fill('test-password')
      await expect(password).toBeInViewport()
    } else {
      await tabTo(page, emailField, emailField.locator('..'))
      await page.keyboard.insertText(email)
      await tabTo(page, password, password.locator('..'))
      await page.keyboard.insertText('test-password')
    }
    await activate(visibility, 'Space')
    await expect(password).toHaveAttribute('type', 'text')
    await activate(visibility, 'Space')
    await expect(password).toHaveAttribute('type', 'password')
    await activate(submit)
    if (mobile) await page.setViewportSize(viewport)
    await expect(a01).toBeChecked()
    await activate(hold)

    const pay = page.getByRole('button', {name:'Thanh toán thử', exact:true})
    await screen('Thông tin giữ ghế', pay)
    await expect(page.getByRole('timer')).toBeVisible()
    await expect(page.getByText('Mã đơn', {exact:true})).toBeVisible()
    const code = page.locator('.booking-code summary')
    await expect(code).toHaveText('0000…000101')
    await expect(page.getByText(bookingId, {exact:true})).toBeHidden()
    await activate(code)
    await expect(page.getByText(bookingId, {exact:true})).toBeVisible()
    // Keep the system clipboard untouched, including in parallel browser runs.
    await page.evaluate(() => {
      let text = ''
      Object.defineProperty(navigator, 'clipboard', {value: {
        writeText: async (value: string) => { text = value },
        readText: async () => text,
      }})
    })
    await activate(page.getByRole('button', {name:'Sao chép mã'}))
    await expect(page.getByText('Đã sao chép mã đầy đủ.')).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(bookingId)
    await activate(pay)

    const history = page.getByRole('link', {name:'Xem đơn của tôi', exact:true})
    const ticket = page.getByRole('region', {name:'Vé của bạn'}).getByText(ticketId, {exact:true})
    await screen('Kết quả đặt vé', history)
    await expect(ticket).toBeVisible()
    await activate(history)
    const reopen = page.getByRole('link', {name:/^Xem vé.*Workshop làm gốm.*A01/})
    await screen('Đơn của tôi', reopen)
    await expect(page.getByText('0000…000101')).toBeVisible()
    await activate(reopen)
    await expect(ticket).toBeVisible()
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
  let expired = false
  await page.route('**/api/v1/catalog/events', route => {
    expect(route.request().headers().authorization).toBeUndefined()
    return route.fulfill({json: cards})
  })
  await page.route('**/api/v1/bookings', route => {
    expect(route.request().headers().authorization).toBe('Bearer ' + token)
    return expired ? route.fulfill({status: 401}) : route.fulfill({json: []})
  })
  await page.goto('/')
  await page.getByRole('link', {name:'Đăng nhập', exact: true}).click()
  await signIn(page, 'wrong-password')
  await expect(page.getByRole('alert')).toBeVisible()
  await signIn(page)
  await expect(page.getByRole('link', { name: 'Tài khoản của tôi', exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('link', { name: 'Tài khoản của tôi', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Tài khoản của tôi' }).click()
  await page.getByRole('button', {name:'Đăng xuất'}).click()
  expired = true
  await expect(page.getByRole('heading', {name:'Sự kiện sắp tới'})).toBeVisible()
  await page.getByRole('link', {name:'Đăng nhập', exact: true}).click()
  await signIn(page)
  await page.getByRole('link', {name:'Đơn của tôi', exact: true}).click()
  await expect(page.getByLabel('Email')).toBeVisible()
  await expect(page.getByText(/Phiên đăng nhập đã hết hạn/)).toBeVisible()
  await page.getByRole('link', {name:'VéPop', exact: true}).click()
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
  await page.getByRole('link', {name:'VéPop', exact: true}).click()
  await expect(page.getByRole('heading', {name:'Sự kiện sắp tới'})).toBeVisible()
  await expect(page.getByText('Demo · Tranh ghế')).toHaveCount(0)
})

test('both login paths converge on an explicit hold and only one guest wins A01', async ({ page, browser, baseURL }) => {
  const other = await browser.newContext({baseURL})
  const minh = await other.newPage()
  const minhUser = {id: '00000000-0000-4000-8000-000000000002', email: 'minh@example.test'}
  const seat = (guest: Page, number: string) => guest.getByRole('radio', {name: new RegExp(number)})
  const hold = (guest: Page) => guest.getByRole('button', {name:'Giữ ghế', exact:true})
  const requests: { owner: string, seatId: string, expectedPrice: string }[] = []
  const expiresAt = '2027-01-20T10:03:00Z'
  let price = '150000.00'
  let winner: string | undefined

  async function setup(guest: Page, guestToken: string) {
    await stubCatalog(guest, () => ({
      ...inventory('early'),
      seats: [
        {seatId: 's1', seatNumber: 'A01', price, currency: 'VND', status: winner ? 'HELD' : 'AVAILABLE'},
        {seatId: 's2', seatNumber: 'A02', price, currency: 'VND', status: 'AVAILABLE'}
      ]
    }))
    await guest.route('**/api/v1/sessions/early/holds', route => {
      const owner = route.request().headers().authorization
      expect(owner).toBe('Bearer ' + guestToken)
      const body = route.request().postDataJSON()
      requests.push({owner, ...body})
      if (body.expectedPrice !== price) return route.fulfill({status: 409, json:{code:'PRICE_CHANGED'}})
      if (winner) return route.fulfill({status: 409, json:{code:'SEAT_HELD'}})
      winner = owner
      return route.fulfill({status: 201, json:{bookingId:'only-order', status:'PENDING_PAYMENT', expiresAt}})
    })
    await guest.route('**/api/v1/bookings/only-order', route => {
      expect(route.request().headers().authorization).toBe(winner)
      return route.fulfill({json: {bookingId:'only-order', status:'PENDING_PAYMENT', expiresAt,
        sessionId:'early', startsAt, eventId:'workshop', eventVisibility:'PUBLIC', seatNumber:'A01',
        eventName:'Workshop làm gốm', bookedPrice:price, currency:'VND', serverNow:'2027-01-20T10:00:00Z'}})
    })
    await guest.route('**/api/v1/bookings/only-order/payment-summary', route => route.fulfill({json:{
      bookingId:'only-order', bookingStatus:'PENDING_PAYMENT', expiresAt, canRetry:true,
      attempts:[], reviews:[], reviewReferences:[], tickets:[]
    }}))
  }

  async function select(guest: Page) {
    await guest.getByRole('link', {name:/Workshop làm gốm/}).click()
    await guest.getByRole('radio', {name:/19:00/}).check()
    await seat(guest, 'A01').check()
  }

  try {
    await setup(page, await stubAuth(page))
    await setup(minh, await stubAuth(minh, minhUser))
    await page.setViewportSize({width:360, height:820})
    await page.goto('/')
    await select(page)
    await hold(page).click()
    await expect(page.getByRole('heading', {name:'Đăng nhập để giữ ghế'})).toBeVisible()
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
    await page.getByRole('link', {name:'Quay lại chọn ghế'}).click()
    await expect(seat(page, 'A01')).toBeChecked()
    expect(requests).toEqual([])

    await hold(page).click()
    price = '175000.00'
    await signIn(page)
    await expect(seat(page, 'A01')).toBeChecked()
    await expect(page.getByRole('alert')).toContainText('Giá ghế A01 đã thay đổi')
    expect(requests).toEqual([])

    await minh.goto('/')
    await minh.getByRole('link', {name:'Đăng nhập', exact:true}).click()
    await signIn(minh, 'test-password', minhUser.email)
    await select(minh)

    const responses = [page, minh].map(guest => guest.waitForResponse(response =>
      response.request().method() === 'POST' && response.url().endsWith('/holds')))
    await Promise.all([hold(page).click(), hold(minh).click()])
    const statuses = (await Promise.all(responses)).map(response => response.status())
    expect([...statuses].sort()).toEqual([201, 409])
    expect(requests).toHaveLength(2)
    expect(new Set(requests.map(request => request.owner)).size).toBe(2)
    for (const request of requests) expect(request).toMatchObject({seatId:'s1', expectedPrice:'175000.00'})
    const guests = [page, minh]
    await expect(guests[statuses.indexOf(201)].getByRole('timer')).toBeVisible()
    const otherGuest = guests[statuses.indexOf(409)]
    await expect(otherGuest.getByRole('alert')).toContainText('A01 vừa được người khác giữ')
    await expect(seat(otherGuest, 'A01')).toBeDisabled()
    await expect(seat(otherGuest, 'A02')).toBeEnabled()
  } finally {
    await other.close()
  }
})
