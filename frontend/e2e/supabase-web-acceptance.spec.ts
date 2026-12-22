import { createHmac } from 'node:crypto'
import { renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Browser, type Page, type Response } from '@playwright/test'

function required(name: string) {
  const value = process.env[name]
  if (!value) throw Error('Missing acceptance setting ' + name)
  return value
}

type Guest = 'LAN' | 'MINH'
type Hold = { bookingId: string; expiresAt: string; seatNumber: string; status: string }
type Attempt = { attemptId: string; expiresAt: string; status: string }

const base = () => required('BOOKING_WEB_BASE_URL')
const fixture = (name: string) => required('BOOKING_WEB_EXPECTED_RUN') + ' ' + name
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const seat = (page: Page, number: string) => page.getByRole('checkbox', { name: new RegExp(number) })
const slot = (page: Page, time: string) => page.getByRole('radio', { name: new RegExp(time) })
const text = (page: Page, value: string) => page.getByText(value, { exact: true })
const history = (page: Page) => page.getByRole('link', { name: 'Đơn của tôi', exact: true })
const orderLink = (page: Page, name: string) => page.getByRole('link', { name: new RegExp(fixture(name)) })
const eventLink = (page: Page, name: string) => page.getByRole('link').filter({
  has: page.getByRole('heading', {name: fixture(name), exact: true})
})
const ends = (response: Response, path: string) => new URL(response.url()).pathname.endsWith(path)

async function signIn(page: Page, guest: Guest) {
  const entry = page.getByRole('link', {name: 'Đăng nhập', exact: true})
  await expect(entry.or(page.getByLabel('Email'))).toBeVisible()
  if (await entry.isVisible()) await entry.click()
  await page.getByLabel('Email').fill(required('BOOKING_WEB_' + guest + '_EMAIL'))
  await page.getByLabel('Mật khẩu', {exact: true}).fill(required('BOOKING_WEB_' + guest + '_PASSWORD'))
  await button(page, 'Đăng nhập').click()
  await expect(page.getByRole('link', { name: 'Tài khoản của tôi' })).toBeVisible()
  await expect(page).not.toHaveURL(/#\/sign-in$/)
}

async function visit(browser: Browser, guest: Guest) {
  const context = await browser.newContext({ baseURL: base(), timezoneId: 'Asia/Ho_Chi_Minh' })
  const page = await context.newPage()
  await page.goto('/')
  await signIn(page, guest)
  return { context, page }
}

async function select(page: Page, event: string, time = '19:00', number = 'A01') {
  await page.getByRole('link', {name: 'VéPop', exact: true}).click()
  await eventLink(page, event).click()
  await slot(page, time).check()
  await seat(page, number).check()
}

function holdResponse(page: Page) {
  return page.waitForResponse(response => ends(response, '/holds') && response.request().method() === 'POST')
}

async function hold(page: Page, number = 'A01'): Promise<Hold> {
  const request = holdResponse(page)
  await button(page, 'Giữ ghế').click()
  const response = await request
  expect(response.status()).toBe(201)
  const data: Hold = await response.json()
  expect(data).toMatchObject({ status: 'PENDING_PAYMENT', seatNumber: number })
  await expect(page.getByRole('timer')).toBeVisible()
  return data
}

async function startPayment(page: Page, order: Hold, label = 'Thanh toán thử'): Promise<Attempt> {
  const opened = page.waitForResponse(r => ends(r, '/bookings/' + order.bookingId + '/payments') &&
    r.request().method() === 'POST')
  const simulated = page.waitForResponse(r => ends(r, '/simulate') && r.request().method() === 'POST')
  await button(page, label).click()
  const response = await opened
  expect(response.status()).toBe(201)
  expect((await simulated).status()).toBe(204)
  const attempt: Attempt = await response.json()
  expect(attempt).toMatchObject({ status: 'PENDING', expiresAt: order.expiresAt })
  await expect(text(page, attempt.attemptId)).toBeVisible()
  await expect(text(page, 'Chưa có kết quả thanh toán')).toBeVisible()
  await expect(text(page, '0 vé')).toBeVisible()
  return attempt
}

async function deliver(page: Page, order: Hold, attempt: Attempt, label: string,
  outcome: 'FAILED' | 'SUCCESS', gatewayAt = new Date().toISOString()) {
  const reference = required('BOOKING_WEB_EXPECTED_RUN') + '-' + label
  const body = JSON.stringify({
    reference, attemptId: attempt.attemptId, bookingId: order.bookingId,
    amount: 150000.50, currency: 'VND', outcome, gatewayAt,
  })
  const signature = createHmac('sha256', required('BOOKING_WEB_GATEWAY_SECRET')).update(body).digest('hex')
  const response = await page.request.post('/api/v1/payment-gateway/results', {
    data: body, headers: { 'Content-Type': 'application/json', 'X-Gateway-Signature': signature },
  })
  expect(response.status()).toBe(200)
  return reference
}

async function buy(page: Page, order: Hold, scenario: 'SC01' | 'SC04') {
  const attempt = await startPayment(page, order)
  await deliver(page, order, attempt, scenario + '-paid', 'SUCCESS')
  const refreshed = page.waitForResponse(r => ends(r, '/payment-summary'))
  await button(page, 'Cập nhật kết quả').click()
  const response = await refreshed
  expect(response.status()).toBe(200)
  const summary = await response.json()
  expect(summary).toMatchObject({ bookingStatus: 'CONFIRMED', tickets: [{ seatNumber: 'A01' }] })
  await expect(text(page, 'Đã thanh toán')).toBeVisible()
  await expect(text(page, 'Đã xác nhận')).toBeVisible()
  await expect(text(page, '1 vé')).toBeVisible()
  await expect(text(page, summary.tickets[0].ticketId)).toBeVisible()
  writeFileSync(join(required('BOOKING_WEB_EVIDENCE_DIR'), scenario + '-ticket.txt'), summary.tickets[0].ticketId)
  return summary.tickets[0].ticketId as string
}

test('005 · Lan mở lại vé có từ V4, Minh không mở được đơn cũ', async ({browser}) => {
  const bookingId = process.env.BOOKING_WEB_V4_ORDER_ID
  test.skip(!bookingId, 'Cần fixture đã tạo trên V4 trước khi Flyway nâng lên V5.')
  const ticketId = required('BOOKING_WEB_V4_TICKET_ID')
  const lan = await visit(browser, 'LAN')
  const minh = await visit(browser, 'MINH')
  try {
    await history(lan.page).click()
    const oldOrder = lan.page.getByRole('link', {name:/^Xem vé/}).and(
      lan.page.locator('a[href="#/bookings/' + bookingId + '"]'))
    await oldOrder.click()
    await expect(lan.page.getByRole('region', {name:'Vé của bạn'}).getByText(ticketId, {exact:true})).toBeVisible()
    await expect(text(lan.page, 'Đã xác nhận')).toBeVisible()
    await expect(text(lan.page, '1 vé')).toBeVisible()

    const url = '/#/bookings/' + bookingId
    const denied = minh.page.waitForResponse(response => ends(response, '/bookings/' + bookingId))
    await minh.page.goto(url)
    expect((await denied).status()).toBe(404)
    await expect(text(minh.page, 'Không tìm thấy đơn giữ ghế.')).toBeVisible()
    await expect(text(minh.page, ticketId)).toHaveCount(0)
  } finally {
    await Promise.all([lan.context.close(), minh.context.close()])
  }
})

test('SC01 · Lan trả trong hạn và tìm lại đúng vé khi đăng nhập trên hồ sơ mới', async ({ browser }) => {
  const first = await visit(browser, 'LAN')
  let ticket: string
  try {
    const { page } = first
    await page.goto('/#/events/' + required('BOOKING_WEB_EMPTY_EVENT_ID'))
    await expect(text(page, 'Sự kiện này chưa có suất mở bán.')).toBeVisible()
    await page.getByRole('link', {name: 'VéPop', exact: true}).click()
    await eventLink(page, 'SC01').click()
    await expect(slot(page, '19:00')).toBeVisible()
    await slot(page, '21:00').check()
    await expect(seat(page, 'A01')).toBeEnabled()
    await slot(page, '19:00').check()
    await expect(seat(page, 'A01')).toHaveAccessibleName(/150\.000,50.*VND.*Còn trống/)
    await seat(page, 'A01').check()
    const order = await hold(page)
    const read = page.waitForResponse(r => ends(r, '/bookings/' + order.bookingId))
    await page.reload()
    expect(await (await read).json()).toMatchObject({ expiresAt: order.expiresAt, bookedPrice: '150000.50',
      seatNumber: 'A01', status: 'PENDING_PAYMENT' })
    ticket = await buy(page, order, 'SC01')
  } finally {
    await first.context.close()
  }
  const fresh = await visit(browser, 'LAN')
  try {
    const { page } = fresh
    await history(page).click()
    await expect(orderLink(page, 'SC01')).toHaveAccessibleName(/A01.*19:00/)
    await orderLink(page, 'SC01').click()
    await expect(text(page, ticket)).toBeVisible()
    await page.getByRole('link', {name: 'VéPop', exact: true}).click()
    await eventLink(page, 'SC01').click()
    await slot(page, '19:00').check()
    await expect(text(page, 'Suất diễn đã kín chỗ.')).toBeVisible()
    await expect(seat(page, 'A01')).toBeDisabled()
  } finally {
    await fresh.context.close()
  }
})

test('SC02 · Hai phiên cùng tranh A01, khách còn lại chọn được A02', async ({ browser }) => {
  const lan = await visit(browser, 'LAN')
  const minh = await visit(browser, 'MINH')
  try {
    const pages = [lan.page, minh.page]
    await Promise.all(pages.map(page => select(page, 'SC02')))
    const pending = pages.map(holdResponse)
    await Promise.all(pages.map(page => button(page, 'Giữ ghế').click()))
    const responses = await Promise.all(pending)
    const statuses = responses.map(response => response.status())
    expect([...statuses].sort()).toEqual([201, 409])
    const winner = pages[statuses.indexOf(201)]
    const other = pages[statuses.indexOf(409)]
    expect(await responses[statuses.indexOf(409)].json()).toMatchObject({ code: 'SEAT_HELD' })
    await expect(winner.getByRole('timer')).toBeVisible()
    await expect(other.getByRole('alert')).toContainText('A01')
    await expect(seat(other, 'A01')).toBeDisabled()
    await slot(other, '21:00').check()
    await expect(seat(other, 'A01')).toBeEnabled()
    await slot(other, '19:00').check()
    await seat(other, 'A02').check()
    await hold(other, 'A02')
  } finally {
    await Promise.all([lan.context.close(), minh.context.close()])
  }
})

test('SC03 · FAILED được thử lại, thu muộn để Lan hết hạn và Minh giữ A01', async ({ browser }) => {
  const lan = await visit(browser, 'LAN')
  const minh = await visit(browser, 'MINH')
  const clock = required('BOOKING_WEB_FIXTURE_CLOCK')
  try {
    let page = lan.page
    await select(page, 'SC03')
    const order = await hold(page)
    const first = await startPayment(page, order)
    await deliver(page, order, first, 'SC03-failed', 'FAILED')
    await button(page, 'Cập nhật kết quả').click()
    await expect(text(page, 'Thanh toán thất bại')).toBeVisible()
    const pending = await startPayment(page, order, 'Thử thanh toán lại')
    expect(pending.attemptId).not.toBe(first.attemptId)
    await expect(page.getByRole('button', { name: /thanh toán thử|thử thanh toán lại/i })).toHaveCount(0)

    await page.route('**/payment-summary', route => route.abort('internetdisconnected'), { times: 1 })
    await page.reload()
    await expect(text(page, 'Không cập nhật được kết quả thanh toán.')).toBeVisible()
    await button(page, 'Cập nhật kết quả').click()
    await expect(text(page, pending.attemptId)).toBeVisible()
    await expect(text(page, 'Chưa có kết quả thanh toán')).toBeVisible()

    await page.close()
    page = await lan.context.newPage()
    await page.goto('/')
    await history(page).click()
    await orderLink(page, 'SC03').click()
    await expect(text(page, pending.attemptId)).toBeVisible()
    await expect(page.getByRole('timer')).toBeVisible()
    writeFileSync(clock + '.new', order.expiresAt)
    renameSync(clock + '.new', clock)
    await page.reload()
    await expect(text(page, 'Đơn hết hạn')).toBeVisible()
    await expect(text(page, pending.attemptId)).toBeVisible()
    await expect(text(page, 'Chưa có kết quả thanh toán')).toBeVisible()
    await expect(text(page, '0 vé')).toBeVisible()
    await expect(page.getByRole('button', { name: /thanh toán thử|thử thanh toán lại/i })).toHaveCount(0)

    await select(minh.page, 'SC03')
    await hold(minh.page)
    const reference = await deliver(page, order, pending, 'SC03-late', 'SUCCESS', order.expiresAt)
    await button(page, 'Cập nhật kết quả').click()
    await expect(text(page, 'Đang đối soát')).toBeVisible()
    await expect(text(page, reference)).toBeVisible()
    await expect(text(page, 'Đã nhận thanh toán sau giờ giữ ghế')).toBeVisible()
    await expect(text(page, 'Đơn hết hạn')).toBeVisible()
    await expect(text(page, '0 vé')).toBeVisible()
    await expect(minh.page.getByRole('timer')).toBeVisible()
  } finally {
    await Promise.all([lan.context.close(), minh.context.close()])
    rmSync(clock, { force: true })
  }
})

type HistoryGate = {
  bookingId?: string
  received: boolean
  containsBooking: boolean
  delivered: boolean
  release?: () => void
}

declare global {
  interface Window {
    historyGate: HistoryGate
  }
}

test('SC04 · Minh thấy 0 đơn/vé của Lan khi dùng link cũ, Back và nhận phản hồi trễ', async ({ page }) => {
  const list = '/api/v1/bookings'
  // Hold the actual response at the browser boundary so it can arrive after the owner changes.
  await page.addInitScript(path => {
    const original = window.fetch.bind(window)
    const gate: HistoryGate = { received: false, containsBooking: false, delivered: false }
    window.historyGate = gate
    window.fetch = async (input, init) => {
      const bookingId = gate.bookingId
      if (input !== path || !bookingId) return original(input, init)
      gate.bookingId = undefined
      const response = await original(input, { ...init, signal: undefined })
      const orders: Hold[] = await response.clone().json()
      gate.containsBooking = response.ok && orders.some(entry => entry.bookingId === bookingId)
      await new Promise<void>(resolve => { gate.release = resolve; gate.received = true })
      gate.delivered = true
      return response
    }
  }, list)
  await page.goto('/')
  await signIn(page, 'LAN')
  await select(page, 'SC04')
  const order = await hold(page)
  const ticket = await buy(page, order, 'SC04')
  const oldUrl = page.url()

  await page.route('**/api/v1/bookings', async route => {
    const response = await route.fetch({
      headers: { ...route.request().headers(), authorization: 'Bearer invalid-acceptance-fixture' },
    })
    expect(response.status()).toBe(401)
    await route.fulfill({ response })
  }, { times: 1 })
  await history(page).click()
  await expect(page.getByText(/Phiên đăng nhập đã hết hạn/)).toBeVisible()
  await signIn(page, 'LAN')
  await orderLink(page, 'SC04').click()
  await expect(text(page, ticket)).toBeVisible()

  await page.evaluate(id => { window.historyGate.bookingId = id }, order.bookingId)
  try {
    await history(page).click()
    await expect.poll(() => page.evaluate(() => window.historyGate.received)).toBe(true)
    expect(await page.evaluate(() => window.historyGate.containsBooking)).toBe(true)
    await page.getByRole('link', { name: 'Tài khoản của tôi' }).click()
    await button(page, 'Đăng xuất').click()
    await signIn(page, 'MINH')
    const minhHistory = page.waitForResponse(response => ends(response, list))
    await history(page).click()
    const newResponse = await minhHistory
    expect(newResponse.status()).toBe(200)
    expect((await newResponse.json()).some((entry: Hold) => entry.bookingId === order.bookingId)).toBe(false)
    await page.evaluate(() => window.historyGate.release?.())
    await expect.poll(() => page.evaluate(() => window.historyGate.delivered)).toBe(true)
    await expect(orderLink(page, 'SC04')).toHaveCount(0)

    const denied = page.waitForResponse(response => ends(response, '/bookings/' + order.bookingId))
    await page.goto(oldUrl)
    expect((await denied).status()).toBe(404)
    await expect(text(page, 'Không tìm thấy đơn giữ ghế.')).toBeVisible()
    await history(page).click()
    await page.goBack()
    await expect(text(page, 'Không tìm thấy đơn giữ ghế.')).toBeVisible()
    await expect(text(page, ticket)).toHaveCount(0)
    await expect(text(page, '1 vé')).toHaveCount(0)
  } finally {
    await page.evaluate(() => window.historyGate.release?.()).catch(() => {})
  }
})
