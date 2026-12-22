import { useEffect, useRef, useState } from 'react'
import type { Access } from '../api/CatalogList'
import { Checkout } from '../payments/Checkout'
import type { BookingStatus } from '../payments/checkoutApi'
import { money, showTime } from './format'
import { eventSessionHref, eventsHref, myBookingsHref } from './bookingLinks'
import { Timer } from 'lucide-react'
import { bookedSeats, type BookedSeat } from './bookingList'
import { BookingCode } from './BookingCode'

interface Detail {
  items?: BookedSeat[]
  eventName: string, startsAt: string, seatNumber: string, bookedPrice: string, currency: string,
  status: BookingStatus, expiresAt: string, serverNow: string, sessionId: string,
  eventId?: string | null, eventVisibility?: string | null, eventSalesStopped?: boolean
}

export function Booking({bookingId, userId, token, onUnauthorized}: Access & {bookingId: string, userId: string}) {
  const [detail, setDetail] = useState<Detail | null>(null)
  const [paymentStatus, setPaymentStatus] = useState<BookingStatus>('PENDING_PAYMENT')
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState('')
  const reload = useRef<() => void>(() => {})

  useEffect(() => {
    const request = new AbortController()
    let pending = false
    let deadline: number | null = null
    let expiryChecked = false
    async function load() {
      if (pending || request.signal.aborted) return
      pending = true
      try {
        const response = await fetch('/api/v1/bookings/' + encodeURIComponent(bookingId), {
          headers: {Authorization: 'Bearer ' + token}, signal: request.signal, cache: 'no-store'
        })
        if (request.signal.aborted) return
        if (response.status === 401) return onUnauthorized()
        if (!response.ok) {
          if (response.status === 404 || response.status === 403) {
            deadline = null
            setDetail(null)
            setError('Không tìm thấy đơn giữ ghế.')
            return
          }
          throw Error()
        }
        const data: Detail = await response.json()
        if (request.signal.aborted) return
        const remaining = Date.parse(data.expiresAt) - Date.parse(data.serverNow)
        if (!Number.isFinite(remaining)) throw Error()
        const now = Math.floor(performance.now())
        deadline = data.status === 'PENDING_PAYMENT' ? Math.min(deadline ?? Infinity, now + remaining) : null
        setDetail(data)
        setError('')
        setSeconds(deadline === null ? 0 : Math.max(0, Math.ceil((deadline - now) / 1000)))
      } catch {
        if (!request.signal.aborted) setError('Không cập nhật được thông tin giữ ghế.')
      } finally {
        pending = false
      }
    }
    function tick() {
      if (deadline === null) return
      const left = Math.max(0, Math.ceil((deadline - Math.floor(performance.now())) / 1000))
      setSeconds(left)
      if (!left && !expiryChecked && !pending) {
        expiryChecked = true
        void load()
      }
    }
    const visible = () => { if (document.visibilityState === 'visible') void load() }
    reload.current = load
    void load()
    const timer = window.setInterval(tick, 250)
    window.addEventListener('focus', visible)
    document.addEventListener('visibilitychange', visible)
    return () => {
      request.abort()
      window.clearInterval(timer)
      window.removeEventListener('focus', visible)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [bookingId, token, onUnauthorized])

  const status = paymentStatus === 'PENDING_PAYMENT' ? detail?.status : paymentStatus
  const clock = [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':')
  const returnToSession = status === 'EXPIRED' && detail?.eventId && !detail.eventSalesStopped &&
    (detail.eventVisibility === 'PUBLIC' || detail.eventVisibility === 'DEMO_ONLY')
    ? eventSessionHref(detail.eventId, detail.sessionId, detail.eventVisibility === 'DEMO_ONLY') : null
  const finished = status === 'EXPIRED' || status === 'CONFIRMED'
  const orderDetails = detail && <dl className="receipt">
    <dt>Mã đơn</dt><dd><BookingCode id={bookingId} /></dd>
    <dt>Giờ tham dự · Giờ Việt Nam</dt><dd><time dateTime={detail.startsAt}>{showTime.format(new Date(detail.startsAt))}</time></dd>
    <dt>Ghế</dt>
    <dd>{bookedSeats(detail)}
      {detail.items && detail.items.length > 1 && <details className="seat-prices">
        <summary>Xem giá từng ghế</summary>
        {detail.items.map(item => <div key={item.seatId}>
          <span>{item.seatNumber}</span> {money(item.bookedPrice, detail.currency)}
        </div>)}
      </details>}
    </dd>
    <dt>{detail.items && detail.items.length > 1 ? 'Tổng tiền' : 'Giá đã chốt'}</dt><dd>{money(detail.bookedPrice, detail.currency)}</dd>
    <dt>Hạn giữ ghế · Giờ Việt Nam</dt><dd><time dateTime={detail.expiresAt}>{showTime.format(new Date(detail.expiresAt))}</time></dd>
  </dl>
  return <section className="booking-view"><h1 tabIndex={-1}>{finished ? 'Kết quả đặt vé' : 'Thông tin giữ ghế'}</h1>
    {error && <><p role="alert">{error}</p><button className="secondary" onClick={() => reload.current()}>Thử lại</button></>}
    {!error && !detail && <p role="status">Đang tải đơn giữ ghế…</p>}
    {detail && <>
      {!finished && <div className="booking-details pending">
        <h2>{detail.eventName}</h2>
        {orderDetails}
      </div>}
      {status === 'PENDING_PAYMENT' && <div className="hold-clock">
        <Timer /><span>Còn lại để thanh toán</span><strong role="timer">{clock}</strong>
      </div>}
      <Checkout bookingId={bookingId} userId={userId} token={token} onUnauthorized={onUnauthorized}
        snapshot={detail} orderStatus={status ?? detail.status}
        canPay={status === 'PENDING_PAYMENT' && seconds > 0 && !error} onStatus={setPaymentStatus} />
      {finished && <div className="booking-details"><h2>{detail.eventName}</h2>{orderDetails}</div>}
    </>}
    <div className="booking-navigation">
      {finished && detail && <a className="primary route-link" href={myBookingsHref}>Xem đơn của tôi</a>}
      <a className="secondary route-link" href={returnToSession ?? eventsHref}>
        {returnToSession ? 'Quay lại chọn ghế' : 'Quay lại chọn sự kiện'}</a>
    </div>
  </section>
}
