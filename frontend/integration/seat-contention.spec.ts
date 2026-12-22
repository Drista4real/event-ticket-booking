import { expect, test, type Page } from '@playwright/test'

function required(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`Missing integration test setting: ${name}`)
  return value
}

const seat = (page: Page, number: string) => page.getByRole('checkbox', { name: new RegExp(number) })
const slot = (page: Page, time: string) => page.getByRole('radio', { name: new RegExp(time) })
const submit = (page: Page) => page.getByRole('button', { name: 'Giữ ghế', exact: true })

async function selectA01(page: Page, customer: 'LAN' | 'MINH') {
  await page.goto(required('BOOKING_WEB_BASE_URL'))
  await page.getByLabel('Email').fill(required(`BOOKING_WEB_${customer}_EMAIL`))
  await page.getByLabel('Mật khẩu', {exact: true}).fill(required(`BOOKING_WEB_${customer}_PASSWORD`))
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await page.getByRole('button', { name: required('BOOKING_WEB_EVENT'), exact: true }).click()
  await slot(page, '19:00').check()
  await seat(page, 'A01').check()
}

function holdResponse(page: Page) {
  return page.waitForResponse(response =>
    response.request().method() === 'POST' && response.url().endsWith('/holds'))
}

test('hai khách cùng giữ A01: một đơn thắng, khách còn lại vẫn chọn được ghế khác', async ({browser}) => {
  const lan = await browser.newContext()
  const minh = await browser.newContext()
  try {
    const pages = await Promise.all([lan.newPage(), minh.newPage()])
    await Promise.all([selectA01(pages[0], 'LAN'), selectA01(pages[1], 'MINH')])
    const pending = pages.map(holdResponse)
    await Promise.all(pages.map(page => submit(page).click()))
    const responses = await Promise.all(pending)
    const statuses = responses.map(response => response.status())
    expect([...statuses].sort()).toEqual([201, 409])
    const winner = pages[statuses.indexOf(201)]
    const other = pages[statuses.indexOf(409)]
    expect(await responses[statuses.indexOf(409)].json()).toMatchObject({ code: 'SEAT_HELD' })

    const receipt = await responses[statuses.indexOf(201)].json()
    const timer = winner.getByRole('timer')
    await expect(timer).toBeVisible()
    const firstReading = await timer.innerText()
    await expect(timer).not.toHaveText(firstReading)
    const refreshed = winner.waitForResponse(r => r.url().includes('/api/v1/bookings/') && r.status() === 200)
    await winner.reload()
    const detail = await (await refreshed).json()
    expect(detail).toMatchObject({ bookingId: receipt.bookingId, expiresAt: receipt.expiresAt,
      seatNumber: 'A01', status: 'PENDING_PAYMENT', currency: 'VND' })
    await expect(winner.getByRole('timer')).toBeVisible()

    await expect(other.getByRole('alert')).toBeVisible()
    await expect(seat(other, 'A01')).toBeDisabled()
    await expect(seat(other, 'A02')).toBeEnabled()
    await slot(other, '21:00').check()
    await expect(seat(other, 'A01')).toBeEnabled()
    await slot(other, '19:00').check()
    await seat(other, 'A02').check()
    const alternate = holdResponse(other)
    await submit(other).click()
    const created = await alternate
    expect(created.status()).toBe(201)
    expect(await created.json()).toMatchObject({seatNumber: 'A02'})
  } finally {
    await Promise.all([lan.close(), minh.close()])
  }
})
