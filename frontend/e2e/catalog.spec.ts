import { test, expect } from '@playwright/test'

test('signs in, restores after reload, chooses a session, signs out and handles a rejected token', async ({ page }) => {
  const id = '00000000-0000-4000-8000-000000000001'
  const email = 'lan@example.test'
  const expires = Math.floor(Date.now() / 1000) + 3600
  const encode = (data: unknown) => Buffer.from(JSON.stringify(data)).toString('base64url')
  const token = [encode({ alg: 'HS256', typ: 'JWT' }), encode({ sub: id, exp: expires, role: 'authenticated' }), 'dGVzdA'].join('.')
  let rejectToken = false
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
  await page.route('**/api/v1/events**', route => {
    if (route.request().headers().authorization !== 'Bearer ' + token || rejectToken) return route.fulfill({status: 401})
    return route.fulfill({json: route.request().url().endsWith('/events') ? [{eventId:'show', name:'Đêm nhạc'}] :
      [{sessionId:'early', startsAt:'2027-01-20T12:00:00Z'}]})
  })
  await page.route('**/api/v1/sessions/early/seats', route => route.fulfill({json: {
    sessionId: 'early', saleStatus: 'OPEN', serverNow: '2027-01-20T10:00:00Z',
    seats: [{seatId: 's1', seatNumber: 'A01', price: '150000.00', currency: 'VND', status: 'AVAILABLE'}]
  }}))
  await page.goto('/')
  const signIn = async (password: string) => {
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Mật khẩu').fill(password)
    await page.getByRole('button', {name:'Đăng nhập'}).click()
  }
  await signIn('wrong-password')
  await expect(page.getByRole('alert')).toBeVisible()
  await signIn('test-password')
  const event = page.getByRole('button', {name:'Đêm nhạc'})
  await expect(event).toBeVisible()
  await page.reload()
  await event.click()
  const session = page.getByRole('radio', {name:/19:00/})
  await session.check()
  await expect(session).toBeChecked()
  await expect(page.getByRole('radio', {name:/A01/})).toBeEnabled()
  await page.getByRole('button', {name:'Đăng xuất'}).click()
  await expect(page.getByLabel('Email')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Email')).toBeVisible()
  await signIn('test-password')
  await expect(event).toBeVisible()
  rejectToken = true
  await event.click()
  await expect(page.getByLabel('Email')).toBeVisible()
  await expect(page.getByText(/Phiên đăng nhập đã hết hạn/)).toBeVisible()
})
