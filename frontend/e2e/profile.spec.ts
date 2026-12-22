import { expect, test, type Page } from '@playwright/test'

const email = 'minhan@example.test'
const auth = 'http://127.0.0.1:54321/auth/v1'
const id = '00000000-0000-4000-8000-000000000081'
const show = {
  eventId: 'concert',
  name: 'Đêm nhạc Ánh Dương',
  nextStartsAt: '2035-01-12T12:00:00Z',
  priceFrom: '250000',
  imageUrl: null,
}
const ticket = {
  bookingId: 'booking-1',
  sessionId: 'session-1',
  eventName: show.name,
  status: 'CONFIRMED',
  ticketCount: 1,
  startsAt: show.nextStartsAt,
  seatNumber: 'A01',
  bookedPrice: show.priceFrom,
  currency: 'VND',
}

async function setup(page: Page, hasOrders = true, staff = false) {
  const updates: Record<string, unknown>[] = []
  const expires = Math.floor(Date.now() / 1000) + 3600
  const encode = (obj: unknown) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const token = [
    encode({ alg: 'HS256', typ: 'JWT' }),
    encode({ sub: id, exp: expires, role: 'authenticated' }),
    'dGVzdA',
  ].join('.')
  const user = {
    id,
    email,
    aud: 'authenticated',
    role: 'authenticated',
    created_at: '2026-12-06T14:30:00Z',
    email_confirmed_at: '2026-12-06T14:31:00Z',
    user_metadata: { full_name: 'Nguyễn Minh An', contact_phone: '090 123 4567', city: 'Hồ Chí Minh' },
    app_metadata: {},
  }
  await page.route(auth + '/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path.endsWith('/logout')) return route.fulfill({ status: 204 })
    if (path.endsWith('/user')) {
      if (request.method() === 'PUT') {
        const body = request.postDataJSON()
        updates.push(body)
        if (body.current_password && body.current_password !== 'initial-password')
          return route.fulfill({
            status: 400,
            json: { code: 400, error_code: 'invalid_credentials', msg: 'Invalid password' },
          })
        if (body.data) Object.assign(user.user_metadata, body.data)
      }
      return route.fulfill({ json: user })
    }
    return route.fulfill({
      json: {
        user,
        access_token: token,
        refresh_token: 'test-refresh',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: expires,
      },
    })
  })
  await page.route('**/api/v1/me/capabilities', (r) =>
    r.fulfill({ json: { canAdmin: staff, canOrganize: staff } })
  )
  await page.route('**/api/v1/catalog/events', (r) =>
    r.fulfill({
      json: [show, { ...show, eventId: 'pottery', name: 'Workshop làm gốm', imageUrl: '/broken-image.jpg' }],
    })
  )
  await page.route('**/api/v1/bookings', (r) => {
    if (r.request().headers().authorization !== 'Bearer ' + token) return r.fulfill({ status: 401 })
    return r.fulfill({
      json: hasOrders
        ? [
            { ...ticket, startsAt: '2020-01-01T00:00:00Z', eventName: 'Suất đã qua' },
            { ...ticket, status: 'PENDING_PAYMENT', startsAt: '2034-11-02T00:00:00Z', eventName: 'Chưa trả tiền' },
            { ...ticket, ticketCount: 0, startsAt: '2034-12-12T00:00:00Z', eventName: 'Chưa có vé' },
            { ...ticket, startsAt: '2035-06-22T00:00:00Z', eventName: 'Suất tháng sáu' },
            ticket,
          ]
        : [],
    })
  })
  return updates
}

async function login(page: Page, href = '/#/account') {
  await page.goto(href)
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Mật khẩu', { exact: true }).fill('initial-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Tài khoản của tôi' })).toBeVisible()
}

test('avatar preview, upload, reload, failed replacement and removal use the signed-in account', async ({page}) => {
  await setup(page)
  let jpeg: Buffer | null = null
  let writes = 0
  await page.route('**/api/v1/me/avatar', async route => {
    const request = route.request()
    expect(request.headers().authorization).toMatch(/^Bearer /)
    if (request.method() === 'PUT') {
      expect(request.headers()['content-type']).toBe('image/jpeg')
      if (++writes === 2) return route.fulfill({status: 503})
      jpeg = request.postDataBuffer()
      expect(jpeg!.length).toBeLessThanOrEqual(131072)
    } else if (request.method() === 'DELETE') {
      jpeg = null
    } else if (jpeg) {
      return route.fulfill({contentType: 'image/jpeg', body: jpeg})
    }
    return route.fulfill({status: 204})
  })
  await login(page)
  const edit = page.getByRole('button', {name:'Đổi ảnh đại diện'})
  const input = page.getByLabel('Tải ảnh đại diện')
  const header = page.getByRole('link', {name:'Tài khoản của tôi'})
  const dialog = page.getByRole('dialog', {name:'Ảnh đại diện'})
  await edit.press('Enter')
  await input.setInputFiles({name:'image.svg', mimeType:'image/svg+xml', buffer:Buffer.from('<svg/>')})
  await expect(dialog.getByRole('alert')).toContainText('5 MB')
  await input.setInputFiles({name:'image.png', mimeType:'image/png', buffer:Buffer.from('broken')})
  await expect(dialog.getByRole('alert')).toContainText('Không đọc được')
  await input.setInputFiles('src/assets/live.webp')
  await expect(dialog.getByRole('img')).toHaveJSProperty('width',256)
  await expect(dialog.getByRole('img')).toHaveJSProperty('height',256)
  await page.keyboard.press('Escape')
  await expect(edit).toBeFocused()
  expect(writes).toBe(0)
  await edit.click()
  await input.setInputFiles('src/assets/live.webp')
  await dialog.getByRole('button', {name:'Lưu ảnh'}).click()
  await expect(header.locator('img')).toHaveJSProperty('naturalHeight',256)
  await page.reload()
  await expect(edit.locator('img')).toHaveJSProperty('naturalWidth',256)
  await edit.click()
  await input.setInputFiles('src/assets/ceramic.webp')
  await dialog.getByRole('button', {name:'Lưu ảnh'}).click()
  await expect(dialog.getByRole('alert')).toContainText('Không lưu được')
  await page.keyboard.press('Escape')
  await edit.click()
  await dialog.getByRole('button', {name:'Xóa ảnh'}).click()
  await dialog.getByRole('button', {name:'Hủy'}).click()
  await expect(header.locator('img')).toBeVisible()
  await edit.click()
  await dialog.getByRole('button', {name:'Xóa ảnh'}).click()
  await dialog.getByRole('button', {name:'Xác nhận xóa'}).click()
  await expect(header).toContainText('MA')
  expect(jpeg).toBeNull()
})

test('crop controls keep the chosen part of a wide image and save only the preview', async ({page}) => {
  await setup(page)
  await page.route('**/api/v1/me/avatar', route => route.fulfill({ status: 204 }))
  await login(page)
  await page.getByRole('button', { name: 'Đổi ảnh đại diện' }).click()
  const source = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 256
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = 'red'
    ctx.fillRect(0, 0, 256, 256)
    ctx.fillStyle = 'blue'
    ctx.fillRect(256, 0, 256, 256)
    return canvas.toDataURL().split(',')[1]
  })
  await page.getByLabel('Tải ảnh đại diện').setInputFiles({
    name: 'two-colors.png', mimeType: 'image/png', buffer: Buffer.from(source, 'base64'),
  })
  const frame = page.getByRole('button', { name: 'Căn giữa ảnh' })
  const zoom = page.getByRole('slider', { name: 'Độ phóng đại' })
  const preview = page.locator('.crop-frame canvas')
  const pixel = (x: number) => preview.evaluate((canvas: HTMLCanvasElement, col) =>
    Array.from(canvas.getContext('2d')!.getImageData(col, 128, 1, 1).data), x)
  await expect(frame).toBeFocused()
  expect(await pixel(150)).toEqual([0, 0, 255, 255])
  await frame.press('Shift+ArrowRight')
  expect(await pixel(150)).toEqual([255, 0, 0, 255])
  await zoom.press('End')
  await expect(zoom).toHaveValue('400')
  await page.getByRole('button', { name: 'Đặt lại' }).click()
  await expect(zoom).toHaveValue('100')
  expect(await pixel(150)).toEqual([0, 0, 255, 255])
  const bounds = (await frame.boundingBox())!
  const cy = bounds.y + bounds.height / 2
  await page.mouse.move(bounds.x + 15, cy)
  await page.mouse.down()
  await page.mouse.move(bounds.x + bounds.width - 15, cy, { steps: 5 })
  await page.mouse.up()
  expect(await pixel(250)).toEqual([255, 0, 0, 255])
  await page.getByRole('button', { name: 'Lưu ảnh' }).click()
  const photo = page.locator('.avatar-edit img')
  await expect(photo).toHaveJSProperty('naturalWidth', 256)
  const red = await photo.evaluate((img: HTMLImageElement) => {
    const ctx = document.createElement('canvas').getContext('2d')!
    ctx.drawImage(img, 0, 0)
    return ctx.getImageData(250, 128, 1, 1).data[0]
  })
  expect(red).toBeGreaterThan(245)
})

test('theme follows device defaults and remembers explicit choices across pages and sign-out', async ({page}) => {
  await setup(page)
  await page.emulateMedia({colorScheme:'dark', reducedMotion:'reduce'})
  await page.goto('/')
  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-theme','dark')
  await page.getByRole('button', {name:'Chuyển sang giao diện sáng'}).press('Enter')
  await page.reload()
  await expect(html).toHaveAttribute('data-theme','light')
  await login(page)
  const toggle = page.getByRole('button', {name:'Giao diện tối', exact:true})
  await expect(toggle).toHaveAttribute('aria-pressed','false')
  await toggle.press('Space')
  await expect(toggle).toHaveAttribute('aria-pressed','true')
  await expect(page.locator('header').getByRole('button',{name:'Đăng xuất'})).toHaveCount(0)
  await page.getByRole('button',{name:'Đăng xuất'}).click()
  await expect(page.getByRole('link', {name:'Đăng nhập',exact:true})).toBeVisible()
  await expect(html).toHaveAttribute('data-theme','dark')
})

test('profile edits are explicit, validated and persisted, and sign-out clears the account view', async ({
  page,
}) => {
  const updates = await setup(page)
  await login(page)
  const view = page.getByRole('link', { name: 'Xem vé' })
  await expect(view).toHaveAttribute('href', '#/bookings/booking-1')
  await expect(page.getByText(show.name)).toBeVisible()
  await expect(page.getByText('Đã xác nhận')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Tất cả đơn' })).toHaveAttribute('href', '#/bookings')
  const edit = page.getByRole('button', { name: 'Chỉnh sửa' })
  await edit.focus()
  await page.keyboard.press('Enter')
  const name = page.getByLabel('Họ và tên')
  await expect(name).toBeFocused()
  await name.fill('Không lưu')
  await page.getByRole('button', { name: 'Hủy' }).click()
  await expect(edit).toBeFocused()
  await edit.click()
  await expect(name).toHaveValue('Nguyễn Minh An')
  await name.fill('  Trần Mai Linh  ')
  const phone = page.getByLabel('Số điện thoại')
  await phone.fill('123abc')
  const save = page.getByRole('button', { name: 'Lưu thay đổi' })
  await save.click()
  await expect(phone).toBeFocused()
  await expect(page.getByRole('alert')).toContainText('8 đến 15')
  expect(updates).toHaveLength(0)
  await phone.fill('')
  await page.getByLabel('Thành phố').fill('  Hà Nội ')
  await save.click()
  await expect(page.getByText('Đã lưu thông tin cá nhân.')).toBeVisible()
  expect(updates).toHaveLength(1)
  expect(updates[0].data).toEqual({ full_name: 'Trần Mai Linh', contact_phone: '', city: 'Hà Nội' })
  expect(updates[0]).not.toHaveProperty('email')
  expect(updates[0]).not.toHaveProperty('password')
  await page.reload()
  await expect(page.getByRole('link', { name: 'Tài khoản của tôi' })).toContainText('ML')
  await expect(page.getByText('Hà Nội')).toBeVisible()
  await page.getByRole('button', { name: 'Đăng xuất' }).click()
  await expect(page.getByRole('link', { name: 'Đăng nhập', exact: true }).first()).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible()
  await expect(page.getByText('Trần Mai Linh')).toHaveCount(0)
})

test('password change requires the current password, rejects mismatches and clears fields on success', async ({
  page,
}) => {
  const updates = await setup(page)
  await login(page, '/#/account/security')
  const current = page.getByLabel('Mật khẩu hiện tại', { exact: true })
  await current.fill('wrong-password')
  const next = page.getByLabel('Mật khẩu mới', { exact: true })
  await next.fill('new-password')
  const confirm = page.getByLabel('Xác nhận mật khẩu mới', { exact: true })
  const submit = page.getByRole('button', { name: 'Đổi mật khẩu' })
  await submit.click()
  await expect(page.getByRole('alert')).toContainText('chưa khớp')
  expect(updates).toHaveLength(0)
  await confirm.fill('new-password')
  await submit.click()
  await expect(page.getByRole('alert')).toContainText('hiện tại chưa đúng')
  await current.fill('initial-password')
  await page.getByRole('button', { name: 'Hiện mật khẩu hiện tại' }).click()
  await expect(current).toHaveAttribute('type', 'text')
  await submit.click()
  await expect(page.getByRole('status')).toHaveText('Đã đổi mật khẩu.')
  expect(updates[1]).toMatchObject({ password: 'new-password', current_password: 'initial-password' })
  expect(updates[1]).not.toHaveProperty('confirm')
  await expect(current).toHaveAttribute('type', 'password')
  for (const input of [current, next, confirm]) await expect(input).toHaveValue('')
})

test('saved events respect the owner, support removal and keep a usable compact account menu', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await setup(page, false, true)
  await login(page)
  await expect(page.getByText('Bạn chưa có vé sắp tới')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Quản trị sự kiện' })).toBeVisible()
  await page.evaluate((id) => {
    localStorage.setItem('saved-events:guest', JSON.stringify(['concert']))
    localStorage.setItem('saved-events:' + id, JSON.stringify(['pottery']))
  }, id)
  await page.getByRole('link', { name: 'Đã lưu' }).click()
  await expect(page.getByText(show.name)).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Workshop làm gốm' })).toHaveAttribute('href', '#/events/pottery')
  await page.getByRole('button', { name: 'Bỏ lưu Workshop làm gốm' }).click()
  await expect(page.getByText('Chưa có sự kiện đã lưu')).toBeVisible()
  expect(await page.evaluate((id) => localStorage.getItem('saved-events:' + id), id)).toBe('[]')
  expect(await page.evaluate(() => localStorage.getItem('saved-events:guest'))).toBe('["concert"]')
  await page.getByRole('link', { name: 'Khám phá', exact: true }).click()
  await page.getByRole('link', { name: 'Tài khoản của tôi' }).click()
  await expect(page.getByText('Thông tin cá nhân')).toBeVisible()
  for (const width of [320, 390, 768, 1024, 1201, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
})
