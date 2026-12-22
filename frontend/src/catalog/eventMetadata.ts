export const categoryLabels = {
  MUSIC: 'Âm nhạc',
  WORKSHOP: 'Workshop',
  SPORT: 'Thể thao',
  ART: 'Nghệ thuật',
  CONFERENCE: 'Hội thảo',
  FILM: 'Điện ảnh',
  OTHER: 'Khác',
} as const

export interface EventMetadata {
  category?: keyof typeof categoryLabels | null
  location?: string | null
  city?: string | null
  address?: string | null
}

export function searchable(name: string) {
  return name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('đ', 'd').trim()
}

export function searchTerms(value: string) {
  return searchable(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

// The order corresponds to the three photos in locations.webp.
const cityAliases = new Map([
  ['Hà Nội', ['ha noi', 'hanoi']],
  ['TP. HCM', ['ho chi minh', 'tp hcm', 'tphcm', 'sai gon', 'saigon', 'hcm']],
  ['Đà Nẵng', ['da nang', 'danang']],
])
export const featuredCities = Array.from(cityAliases.keys())

export function cityOf(event: EventMetadata) {
  const city = event.city?.trim().replace(/\s+/g, ' ') ?? ''
  const place = searchTerms(city || [event.location, event.address].join(' '))
  for (const [label, aliases] of cityAliases) {
    if (city) {
      if (aliases.includes(place.replace(/^(?:thanh pho|tp|tinh) /, ''))) return label
    } else if (aliases.some(alias => ` ${place} `.includes(` ${alias} `))) return label
  }
  return city
}

export function eventPlace(event: EventMetadata, includeAddress = false) {
  const parts = [event.location, includeAddress && event.address].filter(Boolean)
  const city = cityOf(event)
  const place = parts.join(' ')
  if (event.city && cityOf({ location: place }) !== city &&
      !searchTerms(place).includes(searchTerms(city))) parts.push(city)
  return parts.join(', ')
}

export function matchesSearch(event: EventMetadata & {name: string}, genre: string, city: string, query: string) {
  if (!query) return true
  const text = searchTerms([
    event.name, genre, event.location, event.address, city, event.city,
    cityAliases.get(city)?.join(' '),
  ].join(' '))
  return query.split(' ').every(word => text.includes(word))
}
