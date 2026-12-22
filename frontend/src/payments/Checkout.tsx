import { useEffect, useRef, useState } from 'react'
import type { Access } from '../api/CatalogList'
import { bookingStatusLabels } from '../bookings/bookingList'
import { showTime } from '../bookings/format'
import { checkoutApi, CheckoutError, type BookingStatus, type Summary } from './checkoutApi'
import { TicketPass } from '../admission/TicketPass'
import { Ticket } from 'lucide-react'

interface Intent {
  key: string
  attemptId?: string
}

interface Props extends Access {
  bookingId: string
  userId: string
  snapshot: { eventName: string; startsAt: string }
  orderStatus: BookingStatus
  canPay: boolean
  onStatus: (status: BookingStatus) => void
}

const attemptLabels = { PENDING: 'Đang chờ', FAILED: 'Thất bại', SUCCESS: 'Đã thu tiền' }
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

function paymentResult(summary: Summary) {
  if (summary.reviews.some(review => review.reason === 'HOLD_EXPIRED')) {
    return 'Đã nhận thanh toán sau giờ giữ ghế'
  }
  if (summary.attempts.some(attempt => attempt.status === 'SUCCESS')) return 'Đã thanh toán'
  if (summary.attempts.some(attempt => attempt.status === 'PENDING')) return 'Chưa có kết quả thanh toán'
  return summary.attempts.length ? 'Thanh toán thất bại' : 'Chưa có lần thanh toán'
}

function CheckoutResult({summary, orderStatus, snapshot, enabled, access}: {
  summary: Summary | null, orderStatus: BookingStatus, snapshot: Props['snapshot'], enabled: boolean, access: Access
}) {
  return <>
    <div role="status" aria-label="Kết quả thanh toán và đơn">
      <dl className="payment-overview">
        {summary && <div>
          <dt>{enabled ? 'Thanh toán thử' : 'Thanh toán'}</dt>
          <dd>{paymentResult(summary)}</dd>
        </div>}
        <div>
          <dt>Đơn đặt vé</dt>
          <dd data-status={orderStatus}><span>{bookingStatusLabels[orderStatus]}</span>
            {summary && <>{' · '}<span>{summary.tickets.length} vé</span></>}
          </dd>
        </div>
      </dl>
    </div>
    {summary && summary.tickets.length > 0 && <section className="issued-tickets" aria-labelledby="issued-tickets-title">
      <h2 id="issued-tickets-title">Vé của bạn</h2>
      <ul role="list">{summary.tickets.map(ticket => <li key={ticket.ticketId}>
        <article className="ticket-card">
          <h3><Ticket />{snapshot.eventName}</h3>
          <time dateTime={snapshot.startsAt}>{showTime.format(new Date(snapshot.startsAt))}</time>
          <dl>
            <div><dt>Ghế</dt><dd>{ticket.seatNumber}</dd></div>
            <div><dt>Mã vé</dt><dd><code>{ticket.ticketId}</code></dd></div>
          </dl>
          <TicketPass access={access} ticketId={ticket.ticketId} seat={ticket.seatNumber} />
        </article>
      </li>)}</ul>
    </section>}
    {summary && summary.attempts.length > 0 && <ul className="payment-references" role="list">
      {summary.attempts.map(attempt => <li key={attempt.attemptId}>
        <span>Mã lần thử{summary.attempts.length > 1 && ' · ' + attemptLabels[attempt.status]}</span>
        <code>{attempt.attemptId}</code>
      </li>)}
    </ul>}
    {summary && summary.reviews.length > 0 && <section className="payment-review">
      <h3>Đang đối soát</h3>
      <ul className="payment-references" role="list">{summary.reviews.map(review => <li key={review.reference + ':' + review.reason}>
        <strong>{reviewReasons[review.reason] ?? 'Khoản thu cần kiểm tra'}</strong>
        <span>Mã tra cứu</span>
        <code>{review.reference}</code>
      </li>)}</ul>
    </section>}
  </>
}

export function Checkout({ bookingId, userId, token, onUnauthorized, snapshot, orderStatus, canPay, onStatus }: Props) {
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
  const actionLabel = intent ? 'Tiếp tục thanh toán thử'
    : summary?.attempts.some(attempt => attempt.status === 'FAILED') ? 'Thử thanh toán lại'
      : 'Thanh toán thử'

  return <section className="checkout" aria-label="Thanh toán và vé">
    {error && <p role="alert">{error}</p>}
    {!summary && !error && <p>Đang tải kết quả thanh toán…</p>}
    <CheckoutResult summary={summary} orderStatus={orderStatus} snapshot={snapshot} enabled={enabled} access={{ token, onUnauthorized }} />
    {action && <button type="button" className="primary" disabled={busy} onClick={() => run.current(intent ?? { key: crypto.randomUUID() })}>
      {actionLabel}
    </button>}
    {(error || (summary && !action && summary.attempts.some(attempt => attempt.status === 'PENDING'))) &&
      <button type="button" className="secondary" disabled={busy} onClick={() => run.current()}>Cập nhật kết quả</button>}
  </section>
}
