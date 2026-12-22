import { expect, test, type Locator, type Page } from '@playwright/test'
import { signIn, stubAuth } from './catalog-auth'

const code = 'ab3285c3-849a-4b25-aab3-b26e218c522d'
const name = 'Đêm nhạc Ánh Dương'
const startsAt = '2027-01-20T12:00:00Z'
const checkedInAt = '2027-01-20T11:42:00Z'
const session = { sessionId: 'early', startsAt, saleStatus: 'OPEN', available: 9, sold: 1, held: 0 }
const sessions = [session, {...session, sessionId: 'late', startsAt:'2027-01-20T14:00:00Z'}]
const ticket = { ticketId: 'a47b9901-bac9-4d93-bc84-cf32e9ca5790', seatNumber: 'A01' }

async function capture(page: Page, area: Locator, key: string) {
  const dir = process.env.BOOKING_QR_SCREENSHOTS
  if (!dir) return
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({width, height: width === 390 ? 844 : 1024})
    await page.evaluate(() => document.fonts.ready)
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await area.screenshot({path: dir + '/011-' + key + '-' + width + '.png', animations: 'disabled'})
  }
}

test('011 reads the actual ticket QR from a video stream and blocks reuse at the other gate', async ({page}) => {
  test.setTimeout(60000)
  await page.setViewportSize({width: 390, height: 844})
  await stubAuth(page)
  let scans = 0
  await page.route('**/api/v1/**', route => {
    const req = route.request()
    const path = new URL(req.url()).pathname.slice('/api/v1'.length)
    const ok = (json: unknown) => route.fulfill({ json })
    if (path === '/me/capabilities') return ok({ canAdmin:true, canOrganize:true })
    if (path === '/bookings/order') return ok({ bookingId:'order', eventName:name, startsAt, status:'CONFIRMED',
      bookedPrice:'150000', currency:'VND', seatNumber:'A01', expiresAt:checkedInAt, serverNow:checkedInAt })
    if (path.endsWith('/payment-summary')) return ok({ bookingId:'order', bookingStatus:'CONFIRMED',
      attempts:[{ attemptId:'paid', status:'SUCCESS' }], reviews:[], tickets:[ticket] })
    if (path === '/tickets/' + ticket.ticketId + '/entry') return ok(scans ? {checkedInAt} : {code})
    if (path === '/admin/events/show') return ok({ eventId:'show', name, sessions, asOf:checkedInAt,
      organizer:null, saleStatus:'OPEN', stop:null, history:[], revision:0 })
    if (path === '/organizer/events/show') return ok({ id:'show', name, state:'PUBLISHED', slots:[],
      description:'Đêm nhạc', location:'Hà Nội', coverVersion:null })
    if (path === '/check-in/events/show') return ok({ name, sessions })
    if (path === '/check-in/events/show/sessions/early') {
      expect(req.method()).toBe('POST')
      expect(req.postDataJSON()).toEqual({code})
      expect(req.headers().authorization).toMatch(/^Bearer /)
      scans++
      return ok({ status:scans === 1 ? 'CHECKED_IN' : 'ALREADY_USED', checkedInAt, seatNumber:'A01' })
    }
    return route.fulfill({ status:404 })
  })
  await page.goto('/#/bookings/order')
  await signIn(page)
  const reveal = page.getByRole('button', {name:'Hiện mã QR ghế A01'})
  await reveal.click()
  const qr = page.getByRole('img', {name:'Mã QR ghế A01'})
  await expect(qr).toBeVisible()
  await expect(qr).toHaveCSS('transform', 'none')
  await capture(page, page.locator('.ticket-card'), 'ticket')
  if (process.env.BOOKING_QR_SCREENSHOTS) {
    await page.getByRole('button', {name:'Chuyển sang giao diện tối'}).click()
    await capture(page, page.locator('.ticket-card'), 'ticket-dark')
    await page.getByRole('button', {name:'Chuyển sang giao diện sáng'}).click()
  }
  const svg = await qr.evaluate(el => new XMLSerializer().serializeToString(el))
  await page.evaluate(async markup => {
    const img = new Image()
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup)
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 396
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(img, 0, 0, 396, 396)
    const stream = canvas.captureStream(10)
    const timer = setInterval(() => {
      if (!stream.active) return clearInterval(timer)
      ctx.drawImage(img, 0, 0, 396, 396)
    }, 100)
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { configurable:true, value:async () => stream })
  }, svg)

  await page.goto('/#/organizer/events/show')
  const link = page.getByRole('link', {name:'Check-in', exact:true})
  await expect(link).toBeVisible()
  await capture(page, page.locator('.organizer-publish'), 'organizer')
  await link.click()
  const slot = page.getByLabel('Suất diễn', {exact:true})
  await slot.selectOption('early')
  const gate = page.locator('.gate')
  await capture(page, gate, 'gate')
  if (process.env.BOOKING_QR_SCREENSHOTS) {
    await page.getByRole('button', {name:'Chuyển sang giao diện tối'}).click()
    await capture(page, gate, 'gate-dark')
    await page.getByRole('button', {name:'Chuyển sang giao diện sáng'}).click()
  }
  const camera = page.getByText('Mở camera quét QR')
  await camera.click()
  await expect(page.getByText('Được vào cửa')).toBeVisible()
  await expect(gate).toContainText('Ghế A01')
  expect(await page.evaluate(async () => (await navigator.mediaDevices.getUserMedia()).active)).toBe(false)
  expect(scans).toBe(1)
  await capture(page, gate, 'admitted')
  await page.getByText('Kiểm vé tiếp theo').click()
  await expect(camera).toBeVisible()
  await page.goto('/#/admin/events/show')
  await expect(link).toBeVisible()
  await capture(page, page.locator('.admin-area'), 'admin')
  await link.click()
  await slot.selectOption('early')
  await page.evaluate(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {value:async () => { throw Error() }})
  })
  await camera.click()
  await expect(page.getByRole('alert')).toContainText('Không mở được camera')
  await page.getByLabel('Mã vào cửa').fill(code)
  await page.getByText('Kiểm tra vé', {exact:true}).click()
  await expect(page.getByText('Vé đã sử dụng')).toBeVisible()
  await expect(page.getByText('Được vào cửa')).toHaveCount(0)
  expect(scans).toBe(2)
  await capture(page, gate, 'duplicate')
  await page.goto('/#/bookings/order')
  await reveal.click()
  await expect(page.getByText(/Đã vào cửa lúc/)).toBeVisible()
  await expect(qr).toHaveCount(0)
  await capture(page, page.locator('.ticket-card'), 'used')
})
