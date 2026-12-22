import { expect, it } from 'vitest'
import { category } from './EventArt'
import { cityOf, eventPlace, matchesSearch, searchTerms } from './eventMetadata'

const event = {
  eventId: '009', name: 'Workshop bên sông', category: 'ART' as const, city: 'Cần Thơ',
  location: 'Sân khấu Sài Gòn', address: '12 đường Đề Thám',
  nextStartsAt: null, priceFrom: null, imageUrl: null,
}

it('uses declared metadata even when the title and venue suggest different filters', () => {
  expect(category(event)).toBe('Nghệ thuật')
  expect(category({ ...event, category: 'OTHER' })).toBe('Khác')
  expect(category({ ...event, category: undefined })).toBe('Workshop')
  expect(cityOf(event)).toBe('Cần Thơ')
  expect(eventPlace(event, true)).toBe('Sân khấu Sài Gòn, 12 đường Đề Thám, Cần Thơ')
  expect(eventPlace({ location: 'Xưởng, Hà Nội', city: 'Ha Noi' })).toBe('Xưởng, Hà Nội')
  expect(eventPlace({})).toBe('')
})

it('matches every word across fields in any order and accepts Vietnamese equivalents', () => {
  const match = (input: string) => matchesSearch(event, category(event), cityOf(event), searchTerms(input))
  expect(match('NGHE  THUAT, de tham / CAN THO  bên-sông')).toBe(true)
  expect(match('đường 12   san khau')).toBe(true)
  expect(match('san khau hue')).toBe(false)
  expect(match('  ')).toBe(true)
})

it('groups old locations and recognizes common city abbreviations', () => {
  const show = { name: 'Mùa xuân', location: 'Quận 3, Thành phố Hồ Chí Minh' }
  expect(cityOf(show)).toBe('TP. HCM')
  for (const alias of ['Sài Gòn', 'TP.HCM', 'tphcm', 'hồ chí minh']) {
    expect(matchesSearch(show, 'Khác', cityOf(show), searchTerms(alias))).toBe(true)
  }
})
