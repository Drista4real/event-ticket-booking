import { CatalogList, type Access } from '../api/CatalogList'
import { money, showTime } from './format'
import { bookedSeats, bookingStatusLabels, myBookingsPath, type BookingListEntry } from './bookingList'
import { bookingHref, eventsHref } from './bookingLinks'
import { ArrowUpRight, CalendarDays } from 'lucide-react'
import { artwork } from '../catalog/EventArt'
import { shortBookingId } from './BookingCode'

export function MyBookings(access: Access) {
  return <section className="orders-view">
    <h1 tabIndex={-1}>Đơn của tôi</h1>
    <CatalogList<BookingListEntry> {...access} path={myBookingsPath} noun="danh sách đơn" empty="Bạn chưa có đơn đặt vé.">
      {orders => <ul className="booking-history" role="list">{orders.map(order => {
        const titleId = 'order-title-' + order.bookingId
        const startsAt = showTime.format(new Date(order.startsAt))
        const action = order.status === 'CONFIRMED' && order.ticketCount > 0 ? 'Xem vé' : 'Xem đơn'
        return <li key={order.bookingId}><article className="booking-card" aria-labelledby={titleId}>
          <div className="cover" aria-hidden="true" data-art={artwork(order.eventName)} />
          <div className="order-info">
          <div className="booking-card-heading">
            <h2 id={titleId}>{order.eventName}</h2>
            <span className="booking-status" data-status={order.status}>{bookingStatusLabels[order.status]}</span>
          </div>
          <time dateTime={order.startsAt}><CalendarDays size={18} />{startsAt}</time>
          <dl className="booking-card-details">
            <div><dt>Mã đơn</dt><dd><code>{shortBookingId(order.bookingId)}</code></dd></div>
            <div><dt>Ghế</dt><dd>{bookedSeats(order)}</dd></div>
            <div><dt>{order.items && order.items.length > 1 ? 'Tổng tiền' : 'Giá đã chốt'}</dt><dd>{money(order.bookedPrice, order.currency)}</dd></div>
            <div><dt>Vé</dt><dd>{order.ticketCount} vé</dd></div>
            {order.status === 'PENDING_PAYMENT' && <div><dt>Giữ đến</dt>
              <dd><time dateTime={order.expiresAt}>{showTime.format(new Date(order.expiresAt))}</time></dd>
            </div>}
          </dl>
          <a className="primary route-link" href={bookingHref(order.bookingId)}
            aria-label={action + ' · ' + order.eventName + ' · Ghế ' + bookedSeats(order) + ' · ' + startsAt}>{action}<ArrowUpRight size={19} /></a>
          </div>
        </article></li>
      })}</ul>}
    </CatalogList>
    <a className="secondary route-link" href={eventsHref}>Quay lại chọn sự kiện</a>
  </section>
}
