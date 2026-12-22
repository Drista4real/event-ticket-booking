import { test, expect, type Page } from '@playwright/test'

const address = 'customer@example.test'
const password = 'example-password'
const auth = 'http://127.0.0.1:54321/auth/v1'
test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/catalog/events', (r) => r.fulfill({ json: [] }))
})

async function expectInboxHelp(page: Page) {
  const help = page.getByRole('note', { name: 'Tìm email' })
  await expect(help).toContainText('Đặt vé')
  await expect(help).toContainText('Thư rác (Spam)')
  await expect(page.getByRole('button', { name: /Gửi lại sau/ })).toBeDisabled()
}

async function credentials(page: Page) {
  await page.getByLabel('Email', { exact: true }).fill(address)
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password)
}

test('registration checks confirmation and passes only the name to Supabase before asking for verification', async ({
  page,
  baseURL,
}) => {
  let calls = 0
  await page.route(auth + '/signup**', async (r) => {
    calls++
    expect(new URL(r.request().url()).searchParams.get('redirect_to')).toBe(baseURL + '/')
    const body = r.request().postDataJSON()
    expect(body.email).toBe(address)
    expect(body.password).toBe(password)
    expect(body.data).toEqual({ full_name: 'Minh An' })
    await r.fulfill({ json: { id: 'guest', email: address } })
  })
  await page.goto('/#/sign-in')
  await page.getByRole('link', { name: 'Đăng ký ngay' }).click()
  await page.getByLabel('Họ và tên').fill('  Minh An  ')
  await credentials(page)
  const submit = page.getByRole('button', { name: 'Đăng ký', exact: true })
  await submit.click()
  await expect(page.getByRole('alert')).toHaveText('Hai mật khẩu chưa khớp.')
  expect(calls).toBe(0)
  await page.getByLabel('Xác nhận mật khẩu', { exact: true }).fill(password)
  await submit.click()
  await expect(page.getByRole('heading', { name: 'Xác nhận email' })).toBeVisible()
  expect(calls).toBe(1)
  await expect(page.locator('input[type=password]')).toHaveCount(0)
  await expectInboxHelp(page)
  await page.getByRole('button', { name: 'Dùng email khác' }).click()
  await expect(page.getByRole('note', { name: 'Tìm email' })).toHaveCount(0)
})

test('reset requests use the app origin and disclose no account status; a hash alone cannot reset a password', async ({
  page,
  baseURL,
}) => {
  let calls = 0
  await page.route(auth + '/recover**', async (r) => {
    calls++
    expect(new URL(r.request().url()).searchParams.get('redirect_to')).toBe(baseURL + '/')
    expect(r.request().postDataJSON().email).toBe(address)
    await r.fulfill({ json: {} })
  })
  await page.goto('/#/sign-in')
  await page.getByRole('link', { name: 'Quên mật khẩu?' }).click()
  await expect(page.getByRole('heading', { name: 'Quên mật khẩu?' })).toBeVisible()
  await page.getByLabel('Email', { exact: true }).fill(address)
  await page.getByRole('button', { name: 'Gửi liên kết' }).click()
  await expect(page.getByText(/Nếu địa chỉ/)).toBeVisible()
  await expectInboxHelp(page)
  expect(calls).toBe(1)
  await page.goto('/#/reset-password')
  await expect(page.getByRole('heading', { name: 'Liên kết không còn hiệu lực' })).toBeVisible()
  await expect(page.locator('input[type=password]')).toHaveCount(0)
  await page.goto('/#error=access_denied&error_code=otp_expired&error_description=private')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Không thể xác nhận liên kết' })).toBeVisible()
  expect(page.url()).not.toContain('private')
})

test('a real SDK recovery event opens the reset form and a successful update closes that session', async ({
  page,
}) => {
  const user = {
    id: '2bd0f8e8-5e68-4d83-95b4-2799ab7b1f44',
    email: address,
    aud: 'authenticated',
    role: 'authenticated',
  }
  const encode = (data: unknown) => Buffer.from(JSON.stringify(data)).toString('base64url')
  const token = [
    encode({ alg: 'HS256', typ: 'JWT' }),
    encode({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 }),
    'dGVzdA',
  ].join('.')
  const requests: string[] = []
  await page.route(auth + '/**', async (r) => {
    const path = new URL(r.request().url()).pathname
    const method = r.request().method()
    if (path.endsWith('/logout')) {
      requests.push('logout')
      return r.fulfill({ status: 204 })
    }
    if (path.endsWith('/user')) {
      if (method === 'PUT') {
        expect(r.request().postDataJSON().password).toBe(password)
        requests.push('change')
      }
      return r.fulfill({ json: user })
    }
    return r.fulfill({ status: 400, json: {} })
  })
  await page.goto(
    '/#access_token=' + token + '&expires_in=3600&refresh_token=local-test&token_type=bearer&type=recovery'
  )
  await expect(page.getByRole('heading', { name: 'Đặt mật khẩu mới' })).toBeVisible()
  await expect(page).toHaveURL(/#\/reset-password$/)
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill(password)
  await page.getByLabel('Xác nhận mật khẩu', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Lưu mật khẩu' }).click()
  await expect(page.getByRole('heading', { name: 'Đăng nhập', exact: true })).toBeVisible()
  expect(requests).toEqual(['change', 'logout'])
  await expect(page.getByText(/Đã đặt lại mật khẩu/)).toBeVisible()
})

test('recovery retry keeps the inbox guidance visible and announces one new request', async ({ page }) => {
  let calls = 0
  await page.route(auth + '/recover**', async (route) => {
    calls++
    await route.fulfill({ json: {} })
  })
  await page.clock.install()
  await page.goto('/#/forgot-password')
  await page.getByLabel('Email', { exact: true }).fill(address)
  await page.getByRole('button', { name: 'Gửi liên kết' }).click()
  await expectInboxHelp(page)
  await page.clock.fastForward(61000)
  await page.getByRole('button', { name: 'Gửi lại email' }).click()
  await expect(page.getByRole('status')).toHaveText('Đã nhận yêu cầu gửi lại email.')
  await expectInboxHelp(page)
  expect(calls).toBe(2)
})
