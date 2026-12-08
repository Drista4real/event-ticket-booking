import type { BookingStatus } from '../payments/checkoutApi'

export const myBookingsPath = '/bookings'

export const bookingStatusLabels: Record<BookingStatus, string> = {
  PENDING_PAYMENT: 'Chờ thanh toán',
  EXPIRED: 'Đơn hết hạn',
  CONFIRMED: 'Đã xác nhận',
}

export interface BookingListEntry {
  bookingId: string
  eventName: string
  sessionId: string
  startsAt: string
  seatId: string
  seatNumber: string
  bookedPrice: string
  currency: string
  expiresAt: string
  status: BookingStatus
  ticketCount: number
}
