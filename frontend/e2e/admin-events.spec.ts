import { expect, test } from '@playwright/test'

const eventId = '6ac57c04-1717-4570-9451-fa21838ee0dd'
const subject = '6ac57c04-1717-4570-9451-fa21838ee0aa'
const workshop = 'Workshop in tranh nổi'
const path = '/api/v1/admin/events'
const event = {
  eventId, name: workshop, saleStatus: 'OPEN',
  organizer: { subject: '6ac57c04-1717-4570-9451-fa21838ee0bb', displayName: 'Mai' },
}

test('opens /admin from a phone, signs in and reads seat counts for the exact event', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 })
  const expires = Math.floor(Date.now() / 1000) + 3600
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const token = [encode({ alg: 'ES256', typ: 'JWT' }),
    encode({ sub: subject, exp: expires, role: 'authenticated' }), 'dGVzdA'].join('.')

  await page.route('http://127.0.0.1:54321/auth/v1/token?grant_type=password', async route => {
    expect(route.request().postDataJSON()).toMatchObject({ email: 'admin@example.test', password: 'test-password' })
    return route.fulfill({ json: {
      token_type: 'bearer', access_token: token, refresh_token: 'test-refresh',
      expires_in: 3600, expires_at: expires, user: { id: subject, email: 'admin@example.test', aud: 'authenticated',
        role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' },
    } })
  })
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
  await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible()
  await page.getByLabel('Email').fill('admin@example.test')
  await page.getByLabel('Mật khẩu', { exact: true }).fill('test-password')
  await page.getByRole('button', { name: 'Đăng nhập' }).click()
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
