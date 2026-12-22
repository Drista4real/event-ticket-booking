import { test, expect, type Locator, type Page } from '@playwright/test'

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

test('009 combines an explicit category, a new city, address words and a later weekend session', async ({ page }) => {
  const first = { ...events[0], category: 'ART', city: 'Cần Thơ', location: 'Xưởng Mộc', address: '12 đường Đề Thám',
    sessions: [{ startsAt: events[0].nextStartsAt }, { startsAt: '2027-02-07T12:00:00Z' }] }
  const other = { ...first, eventId: 'other', category: 'WORKSHOP', city: 'Huế' }
  await page.route('**/api/v1/catalog/events', route => route.fulfill({ json: [first, other] }))
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/')
  const tiles = page.getByRole('list', { name: 'Danh sách sự kiện' }).getByRole('link')
  const field = page.getByRole('searchbox')
  await field.fill('DE THAM, gom moc')
  await expect(tiles).toHaveCount(2)
  const city = page.getByRole('button', { name: 'Lọc theo thành phố' })
  await city.press('Enter')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: 'Hà Nội' })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Cần Thơ' }).press('Enter')
  await expect(city).toBeFocused()
  await expect(tiles).toHaveCount(1)
  await page.getByRole('button', { name: 'Lọc theo danh mục' }).click()
  await dialog.getByRole('button', { name: 'Nghệ thuật' }).click()
  await page.getByRole('button', { name: 'Cuối tuần' }).click()
  await expect(tiles).toContainText('07/02')
  await expect(tiles).toContainText('Cần Thơ')
  await expect(tiles).toHaveAttribute('href', '#/events/workshop')
  await field.press('Escape')
  const schedule = page.getByRole('region', { name: 'Lịch sự kiện' })
  await expect(schedule.getByRole('button', { name: /Xem ngày/ })).toHaveCount(1)
  await expect(schedule.getByRole('button', { name: 'Xem ngày 07/02/2027' })).toBeVisible()
  await expect(schedule.getByRole('link')).toHaveAttribute('href', '#/events/workshop')
  await field.fill('Hue')
  await expect(page.getByRole('status')).toContainText('Không tìm thấy')
  await page.getByRole('button', { name: 'Xóa bộ lọc' }).click()
  await expect(tiles).toHaveCount(2)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
})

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

test('sign-in artwork has no sample event and focus surrounds the entire field', async ({ page }) => {
  await visit(page)
  await page.getByRole('link', { name: 'Đăng nhập', exact: true }).click()
  const artwork = page.locator('.authart')
  await expect(artwork).toBeVisible()
  await expect(artwork).not.toContainText(events[1].name)
  const email = page.getByLabel('Email', { exact: true })
  await email.focus()
  await expect(email.locator('..')).toHaveCSS('outline-style', 'solid')
  await expect(email).toHaveCSS('outline-style', 'none')
})

test('schedule follows the selected date across months and links to each session', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  const workshop = { ...events[0], sessions: [
    { sessionId: 'early', startsAt: events[0].nextStartsAt },
    { sessionId: 'late', startsAt: '2027-01-05T14:00:00Z' },
  ] }
  await page.route('**/api/v1/catalog/events', route => route.fulfill({ json: [workshop, ...events.slice(1)] }))
  await page.goto('/')
  const schedule = page.getByRole('region', { name: 'Lịch sự kiện' })
  const first = schedule.getByRole('button', { name: 'Xem ngày 05/01/2027' })
  const last = schedule.getByRole('button', { name: 'Xem ngày 01/02/2027' })
  await expect(first).toHaveAttribute('aria-pressed', 'true')
  await expect(schedule.getByRole('link', { name: '21:00' })).toHaveAttribute('href', '#/events/workshop/sessions/late')
  await first.press('ArrowLeft')
  await expect(last).toBeFocused()
  await expect(last).toBeInViewport({ ratio: 1 })
  await expect(last).toHaveAttribute('aria-pressed', 'true')
  await expect(schedule).toContainText('Tháng 2, 2027')
  await expect(schedule.getByRole('link')).toHaveAttribute('href', '#/events/other')
  await schedule.getByRole('button', { name: 'Ngày tiếp theo' }).click()
  await expect(first).toHaveAttribute('aria-pressed', 'true')
  await expect(schedule.getByRole('link', { name: '19:00' })).toHaveAttribute('href', '#/events/workshop/sessions/early')
})

test('desktop keeps one stable search field and preserves the submitted query', async ({page}) => {
  await page.setViewportSize({width: 1100, height: 800})
  await visit(page)
  const input = page.getByRole('searchbox', {name: 'Tìm sự kiện'})
  const header = page.locator('header.home-header')
  const height = await header.evaluate(el => el.clientHeight)
  await expect(page.getByRole('searchbox')).toHaveCount(1)
  const before = await input.boundingBox()
  await input.click()
  expect(await input.boundingBox()).toEqual(before)
  await expect(input).toBeFocused()
  expect(await header.evaluate(el => el.clientHeight)).toBe(height)
  await input.fill('lam gom')
  await input.press('Enter')
  await expect(input).toHaveValue('lam gom')
  await expect(page.getByRole('heading',{name:/Kết quả tìm kiếm/})).toContainText('1 sự kiện phù hợp')
  await expect(page.getByRole('heading',{name:'Đặt vé trong ba bước'})).toHaveCount(0)
  await expect(page.getByRole('searchbox')).toHaveCount(1)
  await page.keyboard.press('/')
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('lam gom')
  await page.getByRole('button', {name: 'Xóa tìm kiếm'}).click()
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('')
  await expect(page.getByRole('region', { name: 'Sự kiện nổi bật' })).toBeVisible()
})

test('mobile search matches Vietnamese without accents and clears empty filters', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await visit(page)
  const field = page.getByRole('searchbox', { name: 'Tìm sự kiện' })
  const header = page.locator('header.home-header')
  const height = await header.evaluate(el => el.clientHeight)
  await header.locator('label[for="event-search"]').click()
  await expect(field).toBeFocused()
  await field.click()
  await expect(field).toBeFocused()
  await field.fill('anh duong')
  const cards = page.getByRole('list', { name: 'Danh sách sự kiện' }).getByRole('link')
  await expect(cards).toHaveCount(1)
  await expect(cards).toHaveAttribute('href', '#/events/concert')
  await field.fill('không có sự kiện này')
  await expect(page.getByRole('status')).toContainText('Không tìm thấy')
  await page.getByRole('button', { name: 'Xóa bộ lọc' }).click()
  await expect(cards).toHaveCount(4)
  await field.fill('đêm nhạc')
  await field.press('Escape')
  await expect(field).toBeFocused()
  await expect(field).toHaveValue('')
  await expect(page.getByRole('searchbox')).toHaveCount(1)
  expect(await header.evaluate(el => el.clientHeight)).toBe(height)
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})

test('a long search keeps filters, empty results and a missing cover usable at narrow widths', async ({page}) => {
  const name = 'Đêm nhạc ' + 'MùaHè'.repeat(32)
  await page.route('**/api/v1/catalog/events', r => r.fulfill({json: [
    {...events[1], name, imageUrl:'/missing.jpg', location:'Hà Nội', sessions:[]},
  ]}))
  await page.route('**/missing.jpg', r => r.fulfill({status:404}))
  await page.goto('/')
  const search = page.getByRole('searchbox')
  await search.fill('ha noi')
  await expect(page.locator('.search-results [data-art=ticket]')).toBeVisible()
  await page.getByRole('button',{name:'Lọc theo danh mục'}).click()
  await page.getByRole('dialog').getByRole('button',{name:'Workshop'}).click()
  await expect(page.getByRole('status')).toContainText('Không tìm thấy')
  await expect(search).toHaveValue('ha noi')
  await search.fill('từkhóadài'.repeat(30))
  for (const width of [320,360,375,390,768,1440]) {
    await page.setViewportSize({width,height:844})
    await expect(page.getByRole('button',{name:'Xóa tìm kiếm'})).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    if (width <= 390) expect(await page.locator('header').evaluate(el=>el.clientHeight)).toBeLessThan(130)
  }
  await page.getByRole('button',{name:'Xóa bộ lọc'}).click()
  await expect(search).toHaveValue('')
  await expect(page.getByRole('list',{name:'Danh sách sự kiện'}).getByRole('heading',{name})).toBeVisible()
})

test('shows every public date, links to its exact session and saves favorites on this device', async ({page})=>{
 const card={...events[0],location:'Xưởng gốm, Hà Nội',sessions:[
  {sessionId:'early',startsAt:events[0].nextStartsAt},
  {sessionId:'next',startsAt:'2027-02-07T12:00:00Z'}
 ]}
 await page.route('**/api/v1/catalog/events',r=>r.fulfill({json:[card]}))
 await page.goto('/')
 await page.getByRole('button',{name:'Lưu Workshop làm gốm'}).click()
 await page.reload()
 await page.getByRole('button',{name:'Đã lưu',exact:true}).click()
 await expect(page.getByRole('dialog').getByRole('link')).toHaveAttribute('href','#/events/workshop')
 await page.keyboard.press('Escape')
 await expect(page.getByRole('button',{name:'Đã lưu',exact:true})).toBeFocused()
 await page.getByRole('button',{name:'Xem ngày 07/02/2027'}).click()
 await expect(page.getByRole('link',{name:'19:00',exact:true})).toHaveAttribute('href','#/events/workshop/sessions/next')
 await page.getByRole('button',{name:'Cuối tuần'}).click()
 await expect(page.getByRole('list',{name:'Danh sách sự kiện'})).toContainText('Tháng 2')
 await page.keyboard.press('/')
 const input=page.getByRole('searchbox')
 await expect(input).toBeFocused()
 await input.fill('ha noi')
 await expect(page.getByRole('list',{name:'Danh sách sự kiện'}).getByRole('link')).toHaveCount(1)
})

test('the saved count leaves a transparent gap in the heart only while visible', async ({ page }) => {
  await visit(page)
  const saved = page.getByRole('button', { name: 'Đã lưu', exact: true })
  const heart = saved.locator('svg')
  await page.getByRole('button', { name: 'Lưu Workshop làm gốm', exact: true }).click()
  await expect(saved.locator('b')).toHaveCSS('border-top-width', '0px')
  await expect(heart).toHaveCSS('mask-image', /radial-gradient/)
  await page.getByRole('button', { name: 'Bỏ lưu Workshop làm gốm', exact: true }).click()
  await expect(heart).toHaveCSS('mask-image', 'none')
})

test('hovered showtimes and selected date filters keep the action colors in both themes', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await visit(page)
  const slot = page.getByRole('region', { name: 'Lịch sự kiện' }).getByRole('link').first()
  const calendar = page.getByRole('button', { name: 'Lịch sự kiện', exact: true })
  const allDates = page.getByRole('button', { name: 'Tất cả ngày', exact: true })
  const action = page.getByRole('link', { name: 'Đăng nhập', exact: true })
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') await page.getByRole('button', { name: 'Chuyển sang giao diện tối' }).click()
    const colors = await action.evaluate(el => {
      const { backgroundColor, color } = getComputedStyle(el)
      return { backgroundColor, color }
    })
    const expectActionOnHover = async (target: Locator) => {
      await target.hover()
      await expect(target).toHaveCSS('background-color', colors.backgroundColor)
      await expect(target).toHaveCSS('color', colors.color)
    }
    await expectActionOnHover(slot)
    await calendar.click()
    await expectActionOnHover(allDates)
    await calendar.click()
  }
})

test('both themes use the active poster, honor pause and reveal cards on scroll', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 1280, height: 720 })
  await visit(page)
  const backdrop = () => page.locator('.gplus').evaluate(el => {
    const style = getComputedStyle(el, '::before')
    return { gradient: style.backgroundImage, motion: style.animationPlayState }
  })
  const light = await backdrop()
  expect(light.gradient).toContain('radial-gradient')
  await page.getByRole('button', { name: 'Tạm dừng trình chiếu' }).click()
  await expect.poll(async () => (await backdrop()).motion).toBe('paused')
  const glow = page.locator('.poster-light .cover')
  await expect(glow).toHaveAttribute('data-art', 'concert')
  await page.getByRole('button', { name: 'Sự kiện tiếp theo' }).click()
  await expect(glow).toHaveAttribute('data-art', 'city')
  await page.getByRole('button', { name: 'Chuyển sang giao diện tối' }).click()
  await expect.poll(async () => (await backdrop()).gradient).not.toBe(light.gradient)
  await page.getByRole('button', { name: 'Phát trình chiếu' }).click()
  await expect.poll(async () => (await backdrop()).motion).toBe('running')
  const cards = page.getByRole('list', { name: 'Danh sách sự kiện' }).getByRole('listitem')
  await expect(cards.first()).toHaveCSS('animation-name', 'none')
  await cards.first().scrollIntoViewIfNeeded()
  await expect(page.locator('.home-header')).toHaveCSS('backdrop-filter', /blur/)
  await expect(cards.first()).toHaveCSS('animation-name', 'enter')
  await expect(cards.nth(1)).not.toHaveCSS('animation-delay', '0s')
})

test('reduced motion keeps the carousel manual and the long-title layout usable',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'})
 await page.setViewportSize({width:390,height:844})
 const title='Hội thảo '+ 'ĐôThị'.repeat(30)
 await page.route('**/api/v1/catalog/events',r=>r.fulfill({json:[{...events[0],name:title,location:'Hà Nội '.repeat(25)},events[2],events[3]]}))
 await page.goto('/')
 const hero=page.getByRole('region',{name:'Sự kiện nổi bật'})
 await expect(page.locator('.poster-light')).toHaveCSS('animation-name', 'none')
 expect(await page.locator('.gplus').evaluate(el => getComputedStyle(el, '::before').animationName)).toBe('none')
 await expect(hero.getByRole('link')).toHaveAttribute('href','#/events/workshop')
 await expect(hero.getByRole('button',{name:/trình chiếu/})).toHaveCount(0)
 await hero.getByRole('link').press('ArrowRight')
 await expect(hero.getByRole('link')).toHaveAttribute('href','#/events/talk')
 const dot = hero.getByRole('button', { name: /Chuyển đến Hội thảo Thiết kế/ })
 await dot.focus()
 await dot.press('ArrowLeft')
 await expect(hero.getByRole('button', { name: /Chuyển đến Hội thảo ĐôThị/ })).toBeFocused()
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390)
})
