import { expect, test, type BrowserContext, type Page } from '@playwright/test'

const organizer = '/organizer/events'
const eventId = 'workshop-006'
const eventName = 'Workshop làm gốm'
const editPath = organizer + '/' + eventId
const statsPath = editPath + '/stats'
const catalogPath = '/catalog/events/' + eventId
const users = {
  mai: '00000000-0000-4000-8000-000000000001',
  an: '00000000-0000-4000-8000-000000000002',
  lan: '00000000-0000-4000-8000-000000000003',
}
type User = keyof typeof users
interface Slot { id: string, startsAt: string, seatCount: number, priceVnd: string }

function fixture() {
  const slots: Slot[] = []
  let event = { id: eventId, name: eventName, description: '', location: '', state: 'DRAFT',
    category: '', city: '', address: '' }
  let created = false
  let seatStatus = 'AVAILABLE'
  const bookedAt = new Date()
  const expiresAt = new Date(bookedAt.getTime() + 180_000).toISOString()
  const bookingId = '00000000-0000-4000-8000-000000000100'
  const ticketId = '006-a01-test-ticket'
  const bookingPath = '/bookings/' + bookingId
  const expires = Math.floor(bookedAt.getTime() / 1000) + 3600
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const token = (user: User) => [encode({ alg: 'ES256', typ: 'JWT' }),
    encode({ sub: users[user], exp: expires, role: 'authenticated' }), 'dGVzdA'].join('.')
  const role = (authorization?: string) => (Object.keys(users) as User[]).find(user => authorization === 'Bearer ' + token(user))
  const card = () => ({ eventId, name: eventName, imageUrl: null, priceFrom: '150000.00', nextStartsAt: slots[0]?.startsAt,
    category: event.category, city: event.city, location: event.location, address: event.address })
  const order = () => ({
    bookingId, sessionId: 'early', seatId: 'a01', seatNumber: 'A01', eventName, expiresAt,
    bookedPrice: '150000.00', currency: 'VND', serverNow: bookedAt.toISOString(), startsAt: slots[0].startsAt,
    status: seatStatus === 'SOLD' ? 'CONFIRMED' : 'PENDING_PAYMENT', ticketCount: seatStatus === 'SOLD' ? 1 : 0,
  })

  async function install(context: BrowserContext) {
    await context.route('http://127.0.0.1:54321/auth/v1/**', async route => {
      if (route.request().url().includes('/logout')) return route.fulfill({ status: 204 })
      const credentials = route.request().postDataJSON()
      const user = (Object.keys(users) as User[]).find(candidate => credentials.email === candidate + '@example.test')
      if (!user || credentials.password !== 'test-password') return route.fulfill({ status: 400 })
      return route.fulfill({ json: { token_type: 'bearer', access_token: token(user), refresh_token: 'test-refresh',
        expires_in: 3600, expires_at: expires, user: { id: users[user], email: credentials.email,
          aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: bookedAt.toISOString() } } })
    })
    await context.route('**/api/v1/**', async route => {
      const request = route.request()
      const path = new URL(request.url()).pathname.slice('/api/v1'.length)
      const user = role(request.headers().authorization)
      const method = request.method()
      const published = event.state === 'PUBLISHED'
      if (path === '/me/capabilities') return route.fulfill({ json: { canOrganize: user === 'mai' || user === 'an' } })
      if (path === organizer) {
        if (method === 'POST' && user === 'mai') {
          expect(request.postDataJSON()).toEqual({ name: eventName })
          created = true
          return route.fulfill({ status: 201, json: event })
        }
        return route.fulfill({ json: user === 'mai' && created ? [event] : [] })
      }
      if (path.startsWith(editPath)) {
        if (user !== 'mai') return route.fulfill({ status: user === 'lan' ? 403 : 404 })
        if (path === statsPath) {
          if (!published) return route.fulfill({ status: 409 })
          const held = seatStatus === 'HELD' ? 1 : 0
          const sold = seatStatus === 'SOLD' ? 1 : 0
          return route.fulfill({ json: { asOf: new Date().toISOString(), sessions: slots.map(slot => ({
            sessionId: slot.id, startsAt: slot.startsAt, available: slot.seatCount - (slot.id === 'early' ? held + sold : 0),
            held: slot.id === 'early' ? held : 0, sold: slot.id === 'early' ? sold : 0,
          })) } })
        }
        if (path === editPath + '/slots') {
          const slot = { ...request.postDataJSON(), id: slots.length === 0 ? 'early' : 'late' }
          slots.push(slot)
          return route.fulfill({ status: 201, json: slot })
        }
        if (path === editPath + '/publish') {
          expect(slots.map(({ startsAt, seatCount, priceVnd }) => [startsAt, seatCount, priceVnd])).toEqual([
            ['2030-01-20T12:00:00.000Z', 20, '150000'], ['2030-01-20T14:00:00.000Z', 12, '180000'],
          ])
          event = { ...event, state: 'PUBLISHED' }
          return route.fulfill({ json: { id: eventId, state: event.state } })
        }
        if (method === 'PATCH') {
          event = { ...event, ...request.postDataJSON() }
          return route.fulfill({ json: event })
        }
        return route.fulfill({ json: { ...event, slots, coverVersion: null } })
      }
      if (path === '/catalog/events') return route.fulfill({ json: published ? [card()] : [] })
      if (published && path === catalogPath) return route.fulfill({ json: {
        ...card(), description: event.description, location: event.location,
        sessions: slots.map(({ id, startsAt, priceVnd }) => ({ sessionId: id, startsAt, priceVnd })),
      } })
      if (published && path === '/catalog/sessions/early/seats') return route.fulfill({ json: {
        sessionId: 'early', saleStatus: 'OPEN', serverNow: bookedAt.toISOString(),
        seats: [{ seatId: 'a01', seatNumber: 'A01', price: '150000.00', currency: 'VND', status: seatStatus }],
      } })
      if (user === 'lan' && path === '/sessions/early/holds' && published) {
        expect(request.postDataJSON()).toEqual({ seatId: 'a01', expectedPrice: '150000.00' })
        seatStatus = 'HELD'
        return route.fulfill({ status: 201, json: order() })
      }
      if (user === 'lan' && seatStatus !== 'AVAILABLE') {
        if (path === '/bookings') return route.fulfill({ json: [order()] })
        if (path === bookingPath) return route.fulfill({ json: order() })
        if (path === bookingPath + '/payment-summary') return route.fulfill({ json: {
          bookingId, bookingStatus: order().status, expiresAt, canRetry: seatStatus !== 'SOLD', reviews: [],
          attempts: seatStatus === 'SOLD' ? [{ attemptId: 'test-attempt', status: 'SUCCESS' }] : [],
          tickets: seatStatus === 'SOLD' ? [{ ticketId, sessionId: 'early', seatId: 'a01', seatNumber: 'A01' }] : [],
        } })
        if (path === bookingPath + '/payments') return route.fulfill({ status: 201, json: { attemptId: 'test-attempt', status: 'PENDING' } })
        if (path === bookingPath + '/payments/test-attempt/simulate') {
          seatStatus = 'SOLD'
          return route.fulfill({ status: 204 })
        }
      }
      return route.fulfill({ status: 404 })
    })
  }

  return { install, ticketId }
}

async function signIn(page: Page, user: User) {
  await page.getByLabel('Email', { exact: true }).fill(user + '@example.test')
  await page.getByLabel('Mật khẩu', { exact: true }).fill('test-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Tài khoản của tôi', exact: true })).toBeVisible()
}

async function addSlot(page: Page, hour: string, seats: string, price: string) {
  await page.getByRole('button', { name: 'Thêm suất' }).click()
  await page.getByLabel('Ngày giờ').fill('2030-01-20T' + hour + ':00')
  await page.getByLabel('Số ghế', { exact: true }).fill(seats)
  await page.getByLabel('Giá vé (VND)').fill(price)
  await page.getByRole('button', { name: 'Lưu suất' }).click()
  await expect(page.getByRole('button', { name: 'Lưu suất' })).toHaveCount(0)
}

test('Mai publishes, Lan buys A01 and reopens the ticket, and An cannot see Mai’s seat stats', async ({ page, browser }) => {
  const backend = fixture()
  await backend.install(page.context())
  const guest = await browser.newContext({ viewport: { width: 360, height: 820 } })
  try {
    await backend.install(guest)
    const lan = await guest.newPage()
    await page.setViewportSize({ width: 360, height: 820 })
    await page.goto('/')
    await page.getByRole('link', { name: 'Đăng nhập', exact: true }).click()
    await signIn(page, 'mai')
    const workspace = page.getByRole('link', { name: 'Sự kiện của tôi', exact: true })
    await workspace.click()
    await page.getByLabel(/^Tên sự kiện/).fill(eventName)
    await page.getByRole('button', { name: 'Tạo bản nháp' }).click()
    await page.getByRole('link', { name: eventName }).click()
    await page.getByLabel('Mô tả').fill('Tự làm một chiếc cốc')
    await page.getByLabel('Địa điểm').fill('Quận 3')
    await page.getByLabel('Danh mục').selectOption('WORKSHOP')
    await page.getByLabel('Tỉnh, thành phố').fill('TP. HCM')
    await page.getByLabel('Địa chỉ').fill('12 đường Tú Xương')
    await page.getByRole('button', { name: 'Lưu bản nháp' }).click()
    await expect(page.getByText('Đã lưu bản nháp.')).toBeVisible()
    await addSlot(page, '19:00', '20', '150000')
    await addSlot(page, '21:00', '12', '180000')
    await page.getByRole('button', { name: 'Xuất bản', exact: true }).click()
    await page.getByRole('button', { name: 'Xác nhận xuất bản' }).click()
    await expect(page.getByLabel('Danh mục')).toBeDisabled()
    await expect(page.getByLabel('Tỉnh, thành phố')).not.toBeEditable()
    await expect(page.getByLabel('Địa chỉ')).not.toBeEditable()
    await page.getByRole('link', { name: 'Thống kê ghế' }).click()

    const table = page.getByRole('table', { name: 'Số ghế theo suất' })
    const counts = (hour: string) => table.getByRole('row', { name: new RegExp(hour) }).getByRole('cell')
    await expect(counts('19:00')).toHaveText(['20', '0', '0'])
    await expect(counts('21:00')).toHaveText(['12', '0', '0'])
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)

    await lan.goto('/')
    await lan.getByRole('searchbox').fill('tu xuong sai gon gom')
    await lan.getByRole('link', { name: /Workshop làm gốm/ }).click()
    await expect(lan.getByText('Quận 3, 12 đường Tú Xương, TP. HCM')).toBeVisible()
    await expect(lan.getByText('Workshop', { exact: true })).toBeVisible()
    await lan.getByRole('radio', { name: /19:00/ }).click()
    await lan.getByRole('checkbox', { name: /A01.*Còn trống/ }).click()
    const hold = lan.getByRole('button', { name: 'Giữ ghế', exact: true })
    await hold.click()
    await signIn(lan, 'lan')
    await expect(lan.getByRole('checkbox', { name: /A01.*Còn trống/ })).toBeChecked()
    await hold.click()
    await expect(lan.getByRole('heading', { name: 'Thông tin giữ ghế' })).toBeVisible()
    await page.getByRole('button', { name: 'Làm mới' }).press('Enter')
    await expect(counts('19:00')).toHaveText(['19', '1', '0'])

    await lan.getByRole('button', { name: 'Thanh toán thử', exact: true }).click()
    const ticket = lan.getByRole('region', { name: 'Vé của bạn' }).getByText(backend.ticketId, { exact: true })
    await expect(ticket).toBeVisible()
    await lan.getByRole('link', { name: 'Tài khoản của tôi' }).click()
    await lan.getByRole('button', { name: 'Đăng xuất' }).click()
    await lan.getByRole('link', { name: 'Đăng nhập', exact: true }).click()
    await signIn(lan, 'lan')
    await lan.getByRole('link', { name: 'Đơn của tôi', exact: true }).click()
    await lan.getByRole('link', { name: /^Xem vé.*Workshop làm gốm.*A01/ }).click()
    await expect(ticket).toBeVisible()
    await page.getByRole('button', { name: 'Làm mới' }).click()
    await expect(counts('19:00')).toHaveText(['19', '0', '1'])
    await expect(counts('21:00')).toHaveText(['12', '0', '0'])

    const privateUrl = page.url()
    await lan.goto(privateUrl)
    await expect(lan.getByRole('alert')).toHaveText('Tài khoản này chưa có quyền tổ chức sự kiện.')
    await page.getByRole('link', { name: 'Tài khoản của tôi' }).click()
    await page.getByRole('button', { name: 'Đăng xuất' }).click()
    await page.getByRole('link', { name: 'Đăng nhập', exact: true }).click()
    await signIn(page, 'an')
    await page.goto(privateUrl)
    await expect(page.getByRole('alert')).toHaveText('Không tìm thấy sự kiện này.')
    await workspace.click()
    await expect(page.getByText('Bạn chưa có sự kiện nào.')).toBeVisible()
    await page.goBack()
    await expect(page.getByRole('alert')).toHaveText('Không tìm thấy sự kiện này.')
    await expect(table).toHaveCount(0)
  } finally {
    await guest.close()
  }
})
