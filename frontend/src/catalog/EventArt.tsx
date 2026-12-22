import { useState } from 'react'
import { Ticket } from 'lucide-react'

export interface EventCard {
  eventId: string
  name: string
  nextStartsAt: string | null
  priceFrom: string | null
  imageUrl: string | null
}

export function searchable(name: string) {
  return name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('đ', 'd').trim()
}

// The public catalog currently supplies a title, but no category field.
export function category(name: string) {
  const title = searchable(name)
  if (/\b(workshop|lop hoc|thuc hanh)\b/.test(title)) return 'Workshop'
  if (/\b(hoi thao|toa dam|hoi nghi|talkshow|seminar|conference)\b/.test(title)) return 'Hội thảo'
  if (/\b(nhac|concert|live show|liveshow|music|symphony|opera|jazz)\b/.test(title)) return 'Âm nhạc'
  return 'Khác'
}

const posters = new Map([
  ['dem nhac anh duong', 'live'],
  ['workshop lam gom', 'ceramic'],
  ['hoi thao thiet ke do thi', 'city'],
])

// The demo catalog appends an edition to each of the three campaign titles.
// Keep the original title on detail pages, reservations, and tickets.
export function posterTitle(name: string) {
  const short = name.replace(/ · Demo tháng \d+$/u, '')
  return posters.has(searchable(short)) ? short : name
}

export function artwork(name: string) {
  return posters.get(searchable(posterTitle(name))) ?? 'ticket'
}

export const date = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric'
})
export const time = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
})

export function Cover({ event, banner = false }: { event: EventCard; banner?: boolean }) {
  const [failedUrl, fail] = useState<string>()
  const custom = failedUrl === event.imageUrl ? null : event.imageUrl
  const art = artwork(event.name)
  return <div className="cover" aria-hidden="true" data-art={custom ? 'upload' : banner && art === 'live' ? 'concert' : art}>
    {custom && <img src={custom} alt="" loading={banner ? 'eager' : 'lazy'}
      onError={() => fail(custom)} />}
    {!custom && art === 'ticket' && <Ticket />}
  </div>
}
