import { test, expect, type Page } from '@playwright/test'

const events = [
  { eventId: 'workshop', name: 'Workshop làm gốm', priceFrom: '150000.00', nextStartsAt: '2027-01-05T12:00:00Z' },
  { eventId: 'concert', name: 'Đêm nhạc Ánh Dương', priceFrom: '250000.00', nextStartsAt: '2027-01-12T12:00:00Z' },
  { eventId: 'talk', name: 'Hội thảo Thiết kế đô thị', priceFrom: '120000.00', nextStartsAt: '2027-01-19T02:00:00Z' },
  { eventId: 'other', name: 'Triển lãm Mùa xuân', priceFrom: null, nextStartsAt: '2027-01-31T17:30:00Z' },
]

async function visit(page: Page) {
  await page.route('**/api/v1/catalog/events', route => route.fulfill({ json: events }))
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sự kiện sắp tới')
}

test('shows the demo artwork and same-day starts without replacing the public event link', async ({ page }) => {
  const cards = events.map(event => ({ ...event, name: event.name + ' · Demo tháng 1' }))
  const details: string[] = []
  await page.route('**/api/v1/catalog/events/**', route => {
    expect(route.request().headers().authorization).toBeUndefined()
    const id = route.request().url().split('/').pop()!
    details.push(id)
    if (id !== 'workshop') return route.fulfill({ status: 503 })
    return route.fulfill({ json: { eventId: id, sessions: [
      { startsAt: '2027-01-05T14:00:00Z' }, { startsAt: cards[0].nextStartsAt },
      { startsAt: '2027-01-05T17:30:00Z' },
    ] } })
  })
  await page.route('**/api/v1/catalog/events', route => route.fulfill({ json: cards }))
  await page.goto('/')
  const workshop = page.getByRole('link', { name: /Workshop làm gốm/ })
  await expect(workshop).toContainText('19:00 · 21:00')
  await expect(workshop).toHaveAttribute('href', '#/events/workshop')
  await expect(page.getByRole('img', { name: 'Ánh Dương' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Hội thảo Thiết kế/ })).toContainText('09:00')
  await page.getByRole('button', { name: 'Workshop', exact: true }).click()
  await expect.poll(() => [...details].sort()).toEqual(['concert', 'talk', 'workshop'])
})

test('filters the public catalog by category, local month and day, then returns to the grid', async ({ page }) => {
  await visit(page)
  const tiles = page.getByRole('list', { name: 'Danh sách sự kiện' }).getByRole('link')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const show = page.getByRole('link', { name: 'Xem sự kiện' })
  await expect(show).toHaveAttribute('href', '#/events/concert')
  await button('Sự kiện tiếp theo').click()
  await expect(show).toHaveAttribute('href', '#/events/talk')
  await button('Sự kiện trước').click()
  await expect(show).toHaveAttribute('href', '#/events/concert')
  await button('Dạng danh sách').click()
  await expect(button('Dạng danh sách')).toHaveAttribute('aria-pressed', 'true')
  await button('Dạng lưới').click()
  await button('Âm nhạc').click()
  await expect(tiles).toHaveCount(1)
  await expect(tiles).toContainText('Đêm nhạc')
  await button('Tất cả').click()
  await page.getByLabel('Tháng diễn ra').selectOption('02/2027')
  await expect(tiles).toHaveCount(1)
  await expect(tiles).toContainText('Triển lãm')
  await page.getByLabel('Tháng diễn ra').selectOption('')
  await button('Lịch sự kiện').click()
  await button('19/01/2027').click()
  await expect(tiles).toHaveCount(1)
  await expect(tiles).toContainText('09:00')
  await button('Lịch sự kiện').click()
  await expect(tiles).toHaveCount(4)
})

test('opens mobile search, matches Vietnamese without accents and clears empty filters', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await visit(page)
  const open = page.getByRole('button', { name: 'Tìm sự kiện' })
  await open.click()
  const field = page.getByRole('searchbox', { name: 'Tìm sự kiện' })
  await expect(field).toBeFocused()
  await field.fill('anh duong')
  const cards = page.getByRole('list', { name: 'Danh sách sự kiện' }).getByRole('link')
  await expect(cards).toHaveCount(1)
  await expect(cards).toHaveAttribute('href', '#/events/concert')
  await field.fill('không có sự kiện này')
  await expect(page.getByRole('status')).toContainText('Không tìm thấy')
  await page.getByRole('button', { name: 'Xóa bộ lọc' }).click()
  await expect(cards).toHaveCount(4)
  await field.press('Escape')
  await expect(open).toBeFocused()
  await expect(field).toBeHidden()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})
