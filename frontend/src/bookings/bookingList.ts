import { seatNumbers } from './format'
import type { BookingStatus } from '../payments/checkoutApi'

export const myBookingsPath = '/bookings'

export const bookingStatusLabels: Record<BookingStatus, string> = {
  PENDING_PAYMENT: 'Chờ thanh toán',
  EXPIRED: 'Đơn hết hạn',
  CONFIRMED: 'Đã xác nhận',
}

export interface BookedSeat {
  seatId: string
  seatNumber: string
  bookedPrice: string
}

export interface BookingListEntry {
  items?: BookedSeat[]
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

export function bookedSeats(order: { items?: BookedSeat[], seatNumber: string }) {
  return order.items?.length ? seatNumbers(order.items) : order.seatNumber
}
