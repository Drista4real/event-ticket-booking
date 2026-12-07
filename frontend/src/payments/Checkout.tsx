import { useEffect, useRef, useState } from 'react'
import type { Access } from '../api/CatalogList'
import { checkoutApi, CheckoutError, type BookingStatus, type Summary } from './checkoutApi'

interface Intent {
  key: string
  attemptId?: string
}

interface Props extends Access {
  bookingId: string
  userId: string
  snapshot: object
  canPay: boolean
  onStatus: (status: BookingStatus) => void
}

const labels = { PENDING: 'Chưa rõ kết quả thanh toán', FAILED: 'Thanh toán thất bại', SUCCESS: 'Đã thu tiền' }
const reviewReasons: Record<string, string> = {
  HOLD_EXPIRED: 'Khoản thu đến sau hạn giữ ghế',
  HOLD_UNAVAILABLE: 'Khoản thu cho ghế không còn giữ',
  EXTRA_PAYMENT: 'Khoản thu thừa',
}

function readIntent(key: string): Intent | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
    return saved && typeof saved.key === 'string' &&
      (saved.attemptId === undefined || typeof saved.attemptId === 'string') ? saved : null
  } catch {
    return null
  }
}

export function Checkout({ bookingId, userId, token, onUnauthorized, snapshot, canPay, onStatus }: Props) {
  const storageKey = 'checkout-intent:' + userId + ':' + bookingId
  const [intent, setIntent] = useState(() => readIntent(storageKey))
  const [summary, setSummary] = useState<Summary | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const run = useRef<(payment?: Intent) => void>(() => {})

  useEffect(() => {
    const scope = new AbortController()
    const api = checkoutApi(bookingId, token, scope.signal)
    let running = false

    function save(payment: Intent | null) {
      if (payment) localStorage.setItem(storageKey, JSON.stringify(payment))
      else localStorage.removeItem(storageKey)
      setIntent(payment)
    }

    async function refresh() {
      const result = await api.summary()
      if (scope.signal.aborted) return null
      const saved = readIntent(storageKey)
      if (saved && (result.bookingStatus !== 'PENDING_PAYMENT' ||
          result.attempts.some(a => a.attemptId === saved.attemptId && a.status !== 'PENDING'))) {
        save(null)
      }
      setSummary(result)
      onStatus(result.bookingStatus)
      return result
    }

    async function execute(payment?: Intent) {
      if (running || scope.signal.aborted) return
      running = true
      setBusy(true)
      setError('')
      let paymentError = ''
      try {
        if (payment) {
          try {
            save(payment)
            let attemptId = payment.attemptId
            if (!attemptId) {
              const attempt = await api.open(payment.key)
              if (scope.signal.aborted) return
              if (attempt.status === 'PENDING') {
                attemptId = attempt.attemptId
                save({ key: payment.key, attemptId })
              }
            }
            if (attemptId) await api.simulate(attemptId)
            if (scope.signal.aborted) return
            save(null)
          } catch (failure) {
            if (scope.signal.aborted) return
            if (failure instanceof CheckoutError) {
              if (failure.status === 401) return onUnauthorized()
              if (failure.status === 409 || failure.status === 404) save(null)
              if (failure.status === 404) paymentError = 'Không tìm thấy yêu cầu thanh toán mô phỏng.'
            }
            if (!(failure instanceof CheckoutError) || failure.status >= 500) {
              paymentError = 'Mất phản hồi thanh toán. Hãy xem kết quả hoặc tiếp tục yêu cầu đang có.'
            }
          }
        }
        const result = await refresh()
        if (result?.bookingStatus === 'PENDING_PAYMENT' && paymentError) setError(paymentError)
      } catch (failure) {
        if (scope.signal.aborted) return
        if (failure instanceof CheckoutError && failure.status === 401) return onUnauthorized()
        if (failure instanceof CheckoutError && failure.status === 404) setSummary(null)
        setError('Không cập nhật được kết quả thanh toán.')
      } finally {
        running = false
        if (!scope.signal.aborted) setBusy(false)
      }
    }

    run.current = execute
    return () => scope.abort()
  }, [bookingId, token, onUnauthorized, storageKey, onStatus])

  useEffect(() => { run.current() }, [snapshot, token, onUnauthorized])

  const enabled = import.meta.env.VITE_ENABLE_MOCK_CHECKOUT === 'true'
  const action = enabled && canPay && summary?.bookingStatus === 'PENDING_PAYMENT' &&
    (intent || summary.canRetry)
  const actionLabel = intent ? 'Tiếp tục thanh toán mô phỏng'
    : summary?.attempts.some(attempt => attempt.status === 'FAILED') ? 'Thử lại thanh toán mô phỏng'
      : 'Thanh toán mô phỏng'

  return <section className="checkout" aria-label="Thanh toán và vé">
    <h2>Thanh toán và vé</h2>
    {error && <p role="alert">{error}</p>}
    {!summary && !error && <p>Đang tải kết quả thanh toán…</p>}
    {summary && <>
      {summary.attempts.length === 0 && <p>Chưa có lần thanh toán.</p>}
      {summary.attempts.length > 0 && <ul className="payment-results">
        {summary.attempts.map(attempt => <li key={attempt.attemptId}>
          <strong>{labels[attempt.status]}</strong>
          <div>Mã lần thử <code>{attempt.attemptId}</code></div>
        </li>)}
      </ul>}
      {summary.reviews.length > 0 && <>
        <h3>Đang đối soát</h3>
        <ul className="payment-results">{summary.reviews.map(review => <li key={review.reference + ':' + review.reason}>
          {reviewReasons[review.reason] ?? 'Khoản thu cần kiểm tra'}
          <div>Mã tra cứu <code>{review.reference}</code></div>
        </li>)}</ul>
      </>}
      <p aria-live="polite">{summary.tickets.length} vé</p>
      {summary.tickets.length > 0 && <ul className="payment-results">{summary.tickets.map(ticket => <li key={ticket.ticketId}>
        <strong>Ghế {ticket.seatNumber}</strong>
        <div>Mã vé <code>{ticket.ticketId}</code></div>
      </li>)}</ul>}
    </>}
    {action && <button type="button" className="primary" disabled={busy} onClick={() => run.current(intent ?? { key: crypto.randomUUID() })}>
      {actionLabel}
    </button>}
    {(error || (summary && !action && summary.attempts.some(attempt => attempt.status === 'PENDING'))) &&
      <button type="button" className="secondary" disabled={busy} onClick={() => run.current()}>Cập nhật kết quả</button>}
  </section>
}
