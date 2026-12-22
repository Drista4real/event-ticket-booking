import { expect, test } from '@playwright/test'
import { signIn, stubAuth } from './catalog-auth'

test('010 keeps six seats through login, one payment, ticket issue and history', async ({ page }) => {
  await page.setViewportSize({width: 390, height: 844})
  await stubAuth(page)
  const event = {eventId: 'show', name: 'Đêm nhạc Ánh Dương', priceFrom: '150000.00',
    nextStartsAt: '2027-01-20T12:00:00Z', category: 'MUSIC', location: 'Sân khấu Ánh Dương', city: 'TP. HCM'}
  const session = {sessionId: 'early', startsAt: event.nextStartsAt}
  const serverNow = '2027-01-20T10:00:00Z'
  const seats = Array.from({length: 9}, (_, i) => ({seatId: 's' + (i+1), seatNumber: 'A0' + (i+1),
    price: i < 3 ? '150000.00' : '180000.00', currency: 'VND', status: 'AVAILABLE'}))
  const items = seats.slice(0,6).map(({seatId, seatNumber, price}) => ({seatId, seatNumber, bookedPrice: price}))
  const numbers = items.map(item => item.seatNumber).join(', ')
  let holds = 0, payments = 0, paid = false
  const bookingId = '10000000-0000-4000-8000-000000000010'
  const order = () => ({bookingId, ...session, serverNow, expiresAt: '2027-01-20T10:10:00Z',
    eventName: event.name, seatId: 's1', seatNumber: 'A01', items, currency: 'VND', bookedPrice: '990000.00',
    status: paid ? 'CONFIRMED' : 'PENDING_PAYMENT', ticketCount: paid ? 6 : 0})
  await page.route('**/api/v1/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/v1'.length)
    if (path === '/catalog/events') return route.fulfill({json:[event]})
    if (path === '/catalog/events/show') return route.fulfill({json:{...event, sessions:[session]}})
    if (path === '/catalog/sessions/early/seats') return route.fulfill({json:{...session,seats,serverNow,saleStatus:'OPEN'}})
    if (path === '/me/capabilities') return route.fulfill({json:{canAdmin:false,canOrganize:false}})
    if (path === '/sessions/early/holds') {
      expect(request.postDataJSON()).toEqual({seats:items.map(i=>({seatId:i.seatId,expectedPrice:i.bookedPrice}))})
      holds++
      return route.fulfill({status:201,json:order()})
    }
    if (path === '/bookings') return route.fulfill({json:[order()]})
    if (path === '/bookings/' + bookingId) return route.fulfill({json:order()})
    if (path.endsWith('/payments')) {
      payments++
      return route.fulfill({status:201,json:{attemptId:'payment',status:'PENDING'}})
    }
    if (path.endsWith('/payment/simulate')) {
      paid = true
      return route.fulfill({status:204})
    }
    if (path.endsWith('/payment-summary')) return route.fulfill({json:{
      bookingId,bookingStatus:order().status,canRetry:!paid,reviews:[],
      attempts:paid ? [{attemptId:'payment',status:'SUCCESS'}] : [],
      tickets:paid ? items.map(i=>({...i,ticketId:'10000000-0000-4000-8000-0000000000'+i.seatNumber.slice(1)})) : [],
    }})
    return route.fulfill({status:404})
  })
  await page.goto('/#/events/show')
  await page.getByRole('radio',{name:/19:00/}).check()
  const boxes = page.getByRole('checkbox',{name:/A0/})
  for(let i=0;i<6;i++) await boxes.nth(i).press('Space')
  await expect(boxes.nth(6)).toBeDisabled()
  await expect(page.locator('.seat-actions')).toContainText('990.000 VND')
  const hold = page.getByRole('button',{name:'Giữ ghế',exact:true})
  await hold.click()
  await expect(page.locator('.sign-in-choice')).toContainText(numbers)
  await signIn(page)
  await expect(page.getByRole('checkbox',{checked:true})).toHaveCount(6)
  expect(holds).toBe(0)
  await hold.click()
  await expect(page.locator('.receipt')).toContainText(numbers)
  await expect(page.locator('.receipt')).toContainText('990.000 VND')
  const pricing = page.getByText('Xem giá từng ghế')
  await pricing.press('Enter')
  await expect(page.locator('.seat-prices div')).toHaveCount(6)
  await expect(page.locator('.seat-prices div').last()).toContainText('A06 180.000 VND')
  await pricing.press('Enter')
  await page.getByRole('button',{name:'Thanh toán thử',exact:true}).click()
  await expect(page.locator('.ticket-card')).toHaveCount(6)
  await page.getByRole('link',{name:'Xem đơn của tôi'}).click()
  await expect(page.locator('.booking-card')).toHaveCount(1)
  await expect(page.locator('.booking-card')).toContainText(numbers)
  await expect(page.locator('.booking-card')).toContainText('6 vé')
  await page.getByRole('link',{name:/Xem vé/}).click()
  await page.reload()
  await expect(page.locator('.ticket-card')).toHaveCount(6)
  for(const [index,item] of items.entries()) {
    await expect(page.locator('.ticket-card').nth(index)).toContainText(item.seatNumber)
  }
  expect([holds,payments]).toEqual([1,1])
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390)
})
