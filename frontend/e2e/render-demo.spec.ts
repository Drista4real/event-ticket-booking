
import { readFileSync } from 'node:fs'
import { expect, test, type Browser, type BrowserContext, type Page, type Response } from '@playwright/test'
import type { Summary } from '../src/payments/checkoutApi'

type Guest = 'LAN' | 'MINH'
type Scenario = 'PURCHASE' | 'CONTENTION'
type Fixture = {
  scenario: Scenario
  name: string
  sessions: { id: string; time: string }[]
  seats: { id: string; number: string }[]
}
type Manifest = { runId: string; projectRef: string; guests: Record<'lan' | 'minh', string>; events: Fixture[] }
type Hold = { bookingId: string; expiresAt: string }
type Order = { bookingId: string; eventName: string; sessionId: string; ticketCount: number }

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const label = (page: Page, text: string) => page.getByText(text, { exact: true })
const seat = (page: Page, number: string) => page.getByRole('radio', { name: new RegExp(number) })
const slot = (page: Page, time: string) => page.getByRole('radio', { name: new RegExp(time) })
const price = /150\.000,50\s+VND/
const priceAndAvailability = /150\.000,50\s+VND.*Còn trống/

function setting(name: string) {
  const value = process.env[name]
  if (!value) throw Error('Missing Render acceptance setting ' + name)
  return value
}

function loadManifest(): Manifest {
  const manifest: Manifest = JSON.parse(readFileSync(setting('BOOKING_DEMO_MANIFEST_PATH'), 'utf8'))
  if (!/^[a-z0-9]{20}$/.test(manifest.projectRef) || manifest.projectRef === 'pzlqguzjoeqpnhmzsynn' ||
      manifest.projectRef !== setting('BOOKING_DEMO_PROJECT_REF') || manifest.guests.lan === manifest.guests.minh) {
    throw Error('Expected the selected demo manifest with two distinct Auth accounts')
  }
  return manifest
}

function fixture(manifest: Manifest, scenario: Scenario) {
  const match = manifest.events.find(event => event.scenario === scenario)
  if (!match) throw Error('Missing demo fixture ' + scenario)
  return match
}

function session(event: Fixture, time: string) {
  const match = event.sessions.find(entry => entry.time === time)
  if (!match) throw Error('Missing session ' + time + ' in ' + event.scenario)
  return match.id
}

function api(page: Page, path: string | RegExp, method = 'GET') {
  const origin = new URL(setting('BOOKING_WEB_BASE_URL')).origin
  return page.waitForResponse(response => {
    const url = new URL(response.url())
    const matches = typeof path === 'string' ? url.pathname === path : path.test(url.pathname)
    return url.origin === origin && matches && response.request().method() === method
  })
}

async function signIn(browser: Browser, contexts: BrowserContext[], manifest: Manifest, guest: Guest) {
  const origin = new URL(setting('BOOKING_WEB_BASE_URL')).origin
  const context = await browser.newContext({ baseURL: origin, timezoneId: 'Asia/Ho_Chi_Minh' })
  contexts.push(context)
  const page = await context.newPage()
  await page.goto('/', { timeout: 120_000 })
  expect(new URL(page.url()).origin === origin).toBe(true)
  await expect(button(page, 'Đăng nhập')).toBeEnabled()
  const authOrigin = 'https://' + manifest.projectRef + '.supabase.co'
  // Never submit the demo passwords to a different Supabase project.
  await context.route(url => url.pathname === '/auth/v1/token', route => {
    return new URL(route.request().url()).origin === authOrigin ? route.continue() : route.abort()
  })

  const email = setting('BOOKING_WEB_' + guest + '_EMAIL')
  const password = setting('BOOKING_WEB_' + guest + '_PASSWORD')
  const catalog = api(page, '/api/v1/events')
  // Passing credentials into the page keeps their values out of Playwright locator logs.
  await page.evaluate(({ email, password }) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    const emailField = document.querySelector<HTMLInputElement>('input[type="email"]')
    const passwordField = document.querySelector<HTMLInputElement>('input[type="password"]')
    if (!setter || !emailField || !passwordField) throw Error('Demo login inputs unavailable')
    setter.call(emailField, email)
    emailField.dispatchEvent(new Event('input', { bubbles: true }))
    setter.call(passwordField, password)
    passwordField.dispatchEvent(new Event('input', { bubbles: true }))
  }, { email, password })
  await button(page, 'Đăng nhập').click()
  const response = await catalog
  expect(response.status()).toBe(200)
  const bearer = (await response.request().headerValue('authorization')) ?? ''
  const segment = bearer.split('.')[1]
  if (!segment) throw Error('Catalog request did not use an Auth JWT')
  const claims: { sub: string; iss: string } = JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'))
  const role = guest === 'LAN' ? 'lan' : 'minh'
  expect(claims.sub === manifest.guests[role]).toBe(true)
  expect(claims.iss === authOrigin + '/auth/v1').toBe(true)
  await expect(button(page, 'Đăng xuất')).toBeVisible()
  return page
}

async function selectEvent(page: Page, event: Fixture) {
  await button(page, event.name).click()
  await expect(slot(page, '19:00')).toBeVisible()
  await expect(slot(page, '21:00')).toBeVisible()
}

async function availableA01(page: Page, time: string) {
  await slot(page, time).check()
  await expect(seat(page, 'A01')).toHaveAccessibleName(priceAndAvailability)
  await expect(seat(page, 'A01')).toBeEnabled()
}

function holdRequest(page: Page, sessionId: string) {
  return api(page, '/api/v1/sessions/' + sessionId + '/holds', 'POST')
}

async function heldA01(response: Response, event: Fixture, sessionId: string): Promise<Hold> {
  expect(response.status()).toBe(201)
  const hold = await response.json()
  expect(hold).toMatchObject({
    sessionId, seatId: event.seats.find(seat => seat.number === 'A01')?.id,
    seatNumber: 'A01', status: 'PENDING_PAYMENT',
  })
  return hold
}

async function history(page: Page): Promise<Order[]> {
  const requested = api(page, '/api/v1/bookings')
  await page.getByRole('link', { name: 'Đơn/vé của tôi', exact: true }).click()
  const response = await requested
  expect(response.status()).toBe(200)
  return response.json()
}

test('AC-01–AC-03 · Lan mua A01, tìm lại đúng vé và Minh không thấy đơn của Lan', async ({ browser }, testInfo) => {
  const manifest = loadManifest()
  const event = fixture(manifest, 'PURCHASE')
  const sessionId = session(event, '19:00')
  const contexts: BrowserContext[] = []
  try {
    const lan = await signIn(browser, contexts, manifest, 'LAN')
    const minh = await signIn(browser, contexts, manifest, 'MINH')
    for (const page of [lan, minh]) {
      await selectEvent(page, event)
      await availableA01(page, '21:00')
      await availableA01(page, '19:00')
    }

    await seat(lan, 'A01').check()
    const requested = holdRequest(lan, sessionId)
    await button(lan, 'Giữ ghế').click()
    const order = await heldA01(await requested, event, sessionId)
    await expect(label(lan, 'Chờ thanh toán')).toBeVisible()
    await expect(lan.getByRole('timer')).toBeVisible()
    await expect(lan.getByText(price)).toBeVisible()
    await expect(lan.locator('dt').filter({ hasText: 'Hạn giữ ghế' }).locator('+ dd time'))
      .toHaveAttribute('datetime', order.expiresAt)

    const checkout = button(lan, 'Thanh toán mô phỏng')
    await expect(checkout).toBeEnabled()
    expect(Date.now()).toBeLessThan(Date.parse(order.expiresAt))
    const simulated = api(lan, new RegExp('^/api/v1/bookings/' + order.bookingId + '/payments/[^/]+/simulate$'), 'POST')
    await checkout.click()
    expect((await simulated).status()).toBe(204)
    await expect(label(lan, 'Đã thu tiền')).toBeVisible()
    await expect(label(lan, 'Đã xác nhận')).toBeVisible()
    await expect(label(lan, '1 vé')).toBeVisible()
    const codes = lan.getByRole('region', { name: 'Thanh toán và vé' }).locator('li').filter({ hasText: 'Mã vé' })
    await expect(codes).toHaveCount(1)
    await expect(codes).toContainText('Ghế A01')
    const ticketId = await codes.locator('code').innerText()
    await lan.context().close()

    const fresh = await signIn(browser, contexts, manifest, 'LAN')
    const lanOrders = await history(fresh)
    expect(lanOrders.filter(entry => entry.eventName === event.name)).toMatchObject([
      { bookingId: order.bookingId, sessionId, ticketCount: 1 },
    ])
    const orderLink = fresh.getByRole('link').filter({ hasText: event.name })
    await expect(orderLink).toHaveAccessibleName(/A01.*19:00/)
    await orderLink.click()
    await expect(label(fresh, ticketId)).toBeVisible()
    const summaryRequest = api(fresh, '/api/v1/bookings/' + order.bookingId + '/payment-summary')
    await fresh.reload()
    const summaryResponse = await summaryRequest
    expect(summaryResponse.status()).toBe(200)
    const summary: Summary = await summaryResponse.json()
    expect(summary).toMatchObject({
      bookingId: order.bookingId, bookingStatus: 'CONFIRMED',
      attempts: [{ status: 'SUCCESS' }], tickets: [{ ticketId, seatNumber: 'A01' }], reviews: [],
    })
    await expect(label(fresh, ticketId)).toBeVisible()

    const minhOrders = await history(minh)
    expect(minhOrders.filter(entry => entry.eventName === event.name || entry.bookingId === order.bookingId)).toEqual([])
    await expect(minh.getByRole('link').filter({ hasText: event.name })).toHaveCount(0)
    await expect(label(minh, ticketId)).toHaveCount(0)
    await testInfo.attach('render-purchase', {
      contentType: 'application/json',
      body: JSON.stringify({ runId: manifest.runId, bookingId: order.bookingId, ticketId }),
    })
  } finally {
    await Promise.all(contexts.map(context => context.close()))
  }
})

test('AC-04–AC-05 · Hai khách tranh A01 suất 19:00 và khách còn lại chọn được A02', async ({ browser }, testInfo) => {
  const manifest = loadManifest()
  const event = fixture(manifest, 'CONTENTION')
  const sessionId = session(event, '19:00')
  const contexts: BrowserContext[] = []
  try {
    const lan = await signIn(browser, contexts, manifest, 'LAN')
    const minh = await signIn(browser, contexts, manifest, 'MINH')
    const guests = [{ role: 'LAN', page: lan }, { role: 'MINH', page: minh }]
    await Promise.all(guests.map(async ({ page }) => {
      await selectEvent(page, event)
      await availableA01(page, '19:00')
      await seat(page, 'A01').check()
    }))

    const responses = guests.map(({ page }) => holdRequest(page, sessionId))
    await Promise.all(guests.map(({ page }) => button(page, 'Giữ ghế').click()))
    const results = await Promise.all(responses)
    const statuses = results.map(result => result.status())
    expect([...statuses].sort()).toEqual([201, 409])
    const winnerIndex = statuses.indexOf(201)
    const loserIndex = statuses.indexOf(409)
    const order = await heldA01(results[winnerIndex], event, sessionId)
    expect(await results[loserIndex].json()).toMatchObject({ code: 'SEAT_HELD' })
    await expect(guests[winnerIndex].page.getByRole('timer')).toBeVisible()

    const loser = guests[loserIndex].page
    await expect(loser.getByRole('alert')).toHaveText('Ghế A01 vừa được người khác giữ. Vui lòng chọn ghế khác.')
    await expect(seat(loser, 'A01')).toBeDisabled()
    await availableA01(loser, '21:00')
    await seat(loser, 'A01').check()
    await slot(loser, '19:00').check()
    await expect(seat(loser, 'A01')).toHaveAccessibleName(/Đang được giữ/)
    await expect(seat(loser, 'A01')).toBeDisabled()
    await expect(seat(loser, 'A02')).toHaveAccessibleName(priceAndAvailability)
    await seat(loser, 'A02').check()
    await expect(seat(loser, 'A02')).toBeChecked()
    await expect(button(loser, 'Giữ ghế')).toBeEnabled()

    const loserOrders = await history(loser)
    expect(loserOrders.filter(entry => entry.eventName === event.name)).toEqual([])
    await testInfo.attach('render-contention', {
      contentType: 'application/json',
      body: JSON.stringify({ runId: manifest.runId, bookingId: order.bookingId, winner: guests[winnerIndex].role }),
    })
  } finally {
    await Promise.all(contexts.map(context => context.close()))
  }
})
