import type { Page } from '@playwright/test'

const id = '00000000-0000-4000-8000-000000000001'
export const email = 'lan@example.test'

export async function stubAuth(page: Page, guest = {id, email}) {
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

export async function signIn(page: Page, password = 'test-password', address = email) {
  await page.getByLabel('Email').fill(address)
  await page.getByLabel('Mật khẩu', {exact: true}).fill(password)
  await page.getByRole('button', {name:'Đăng nhập', exact: true}).click()
}
