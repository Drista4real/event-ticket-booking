export type SaleStatus = 'OPEN' | 'CLOSED' | 'STOPPED'
export type Organizer = { subject: string; displayName: string | null }

export interface EventSummary {
  eventId: string
  name: string
  organizer: Organizer | null
  saleStatus: SaleStatus
}

export interface StopDecision {
  eventId: string
  adminSubject: string
  stoppedAt: string
  reason: string
}

export interface SalesDecision {
  eventId: string
  revision: number
  kind: 'STOP' | 'REOPEN'
  adminSubject: string
  decidedAt: string
  reason: string
}

export type EventCover = { version: string | null; imageUrl: string | null }

export interface EventDetail extends EventSummary {
  cover?: EventCover
  asOf: string
  revision: number
  sessions: { sessionId: string; startsAt: string; available: number; held: number; sold: number;
    saleStatus: 'OPEN' | 'CLOSED'; eligibleIfReopened: boolean }[]
  stop: StopDecision | null
  history: SalesDecision[]
}

export const sessionTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

export function organizerName(organizer: Organizer | null) {
  return organizer?.displayName ?? organizer?.subject ?? 'Chưa có thông tin người tổ chức'
}
