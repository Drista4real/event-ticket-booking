export type BookingStatus = 'PENDING_PAYMENT' | 'EXPIRED' | 'CONFIRMED'

type PaymentStatus = 'PENDING' | 'FAILED' | 'SUCCESS'
export interface Attempt {
  attemptId: string
  status: PaymentStatus
}

export interface Summary {
  bookingId: string
  bookingStatus: BookingStatus
  attempts: Attempt[]
  tickets: { ticketId: string; seatNumber: string }[]
  reviews: { reference: string; reason: string }[]
  canRetry: boolean
}

export class CheckoutError extends Error {
  constructor(readonly status: number) { super('Checkout request failed') }
}

export function checkoutApi(bookingId: string, token: string, signal: AbortSignal) {
  const path = '/api/v1/bookings/' + encodeURIComponent(bookingId)
  async function request(resource: string, method = 'GET', key?: string) {
    const headers = new Headers({ Authorization: 'Bearer ' + token })
    if (key) headers.set('Idempotency-Key', key)
    const response = await fetch(path + resource, { method, headers, signal, cache: 'no-store' })
    if (!response.ok) throw new CheckoutError(response.status)
    return response
  }

  return {
    async summary(): Promise<Summary> {
      const result: Summary = await (await request('/payment-summary')).json()
      if (result.bookingId !== bookingId || !Array.isArray(result.attempts)
          || !Array.isArray(result.tickets) || !Array.isArray(result.reviews)) throw Error('Invalid payment summary')
      return result
    },
    async open(key: string): Promise<Attempt> {
      return (await request('/payments', 'POST', key)).json()
    },
    async simulate(id: string) {
      await request('/payments/' + encodeURIComponent(id) + '/simulate', 'POST')
    },
  }
}
