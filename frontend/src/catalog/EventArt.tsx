import { useState } from 'react'
import { Ticket } from 'lucide-react'
import { categoryLabels, searchable, type EventMetadata } from './eventMetadata'

export interface EventCard extends EventMetadata {
  eventId: string
  name: string
  nextStartsAt: string | null
  priceFrom: string | null
  imageUrl: string | null
  sessions?: { sessionId?: string; startsAt: string }[]
}

// Older catalog entries can lack a category. Never override a declared category, including OTHER.
export function category({ category, name }: EventCard) {
  if (category && Object.hasOwn(categoryLabels, category)) return categoryLabels[category]
  const title = searchable(name)
  if (/\b(workshop|lop hoc|thuc hanh|cam hoa|pha phin)\b/.test(title)) return 'Workshop'
  if (/\b(hoi thao|toa dam|hoi nghi|talkshow|seminar|conference)\b/.test(title)) return 'Hội thảo'
  if (/\b(nhac|concert|live show|liveshow|music|symphony|opera|jazz|le hoi trang xanh)\b/.test(title))
    return 'Âm nhạc'
  if (/\b(chay|marathon|bong|the thao|pickleball|cau long)\b/.test(title)) return 'Thể thao'
  if (/\b(ballet|trien lam|kich|hai doc thoai|cuoi mot toi|nghe thuat)\b/.test(title)) return 'Nghệ thuật'
  if (/\b(phim|dien anh|cinema)\b/.test(title)) return 'Điện ảnh'
  return 'Khác'
}

const posters = new Map([
  ['dem nhac anh duong', 'live'],
  ['jazz ben song', 'jazz'],
  ['ballet · mua hoa no', 'ballet'],
  ['chay cung binh minh', 'run'],
  ['cam hoa theo mua', 'flowers'],
  ['le hoi trang xanh', 'moon'],
  ['dem phim ngoai troi', 'film'],
  ['pha phin, ke chuyen', 'coffee'],
  ['cuoi mot toi', 'comedy'],
  ['bong ban mo rong', 'sport'],
  ['workshop lam gom', 'ceramic'],
  ['hoi thao thiet ke do thi', 'city'],
])

// The demo catalog appends an edition to each of the three campaign titles.
// Details show the edition separately. Reservations and tickets keep the complete title.
export function posterTitle(name: string) {
  const short = name.replace(/ · Demo tháng \d+$/u, '')
  return posters.has(searchable(short)) ? short : name
}

export function artwork(name: string) {
  return posters.get(searchable(posterTitle(name))) ?? 'ticket'
}

export const date = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})
export const time = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

export function Cover({ event, banner = false }: { event: Pick<EventCard, 'name' | 'imageUrl'>; banner?: boolean }) {
  const [failedUrl, fail] = useState<string>()
  const custom = failedUrl === event.imageUrl ? null : event.imageUrl
  const art = artwork(event.name)
  const cell = ['jazz', 'ballet', 'run', 'flowers', 'moon', 'film', 'coffee', 'comedy', 'sport'].indexOf(art)
  return (
    <div
      className="cover art"
      aria-hidden="true"
      data-art={custom ? 'upload' : banner && art === 'live' ? 'concert' : art}
    >
      {!custom && cell >= 0 && (
        <span
          className="sprite bg-bill"
          style={{ backgroundPosition: (cell % 3) * 50 + '% ' + Math.floor(cell / 3) * 50 + '%' }}
        />
      )}
      {custom && <img src={custom} alt="" loading={banner ? 'eager' : 'lazy'} onError={() => fail(custom)} />}
      {!custom && art === 'ticket' && <Ticket />}
    </div>
  )
}
