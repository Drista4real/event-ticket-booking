import { CatalogList, type Access } from '../api/CatalogList'
import { money, showTime } from './format'
import { bookingStatusLabels, myBookingsPath, type BookingListEntry } from './bookingList'
import { bookingHref, eventsHref } from './bookingLinks'

export function MyBookings(access: Access) {
  return <section className="orders-view">
    <h1 tabIndex={-1}>Đơn của tôi</h1>
    <CatalogList<BookingListEntry> {...access} path={myBookingsPath} noun="danh sách đơn" empty="Bạn chưa có đơn đặt vé.">
      {orders => <ul className="booking-history" role="list">{orders.map(order => {
        const titleId = 'order-title-' + order.bookingId
        const startsAt = showTime.format(new Date(order.startsAt))
        const action = order.status === 'CONFIRMED' && order.ticketCount > 0 ? 'Xem vé' : 'Xem đơn'
        return <li key={order.bookingId}><article className="booking-card" aria-labelledby={titleId}>
          <div className="booking-card-heading">
            <h2 id={titleId}>{order.eventName}</h2>
            <span className="booking-status" data-status={order.status}>{bookingStatusLabels[order.status]}</span>
          </div>
          <time dateTime={order.startsAt}>{startsAt}</time>
          <dl className="booking-card-details">
            <div><dt>Ghế</dt><dd>{order.seatNumber}</dd></div>
            <div><dt>Giá đã chốt</dt><dd>{money(order.bookedPrice, order.currency)}</dd></div>
            <div><dt>Vé</dt><dd>{order.ticketCount} vé</dd></div>
            {order.status === 'PENDING_PAYMENT' && <div><dt>Giữ đến</dt>
              <dd><time dateTime={order.expiresAt}>{showTime.format(new Date(order.expiresAt))}</time></dd>
            </div>}
          </dl>
          <a className="secondary route-link" href={bookingHref(order.bookingId)}
            aria-label={action + ' · ' + order.eventName + ' · Ghế ' + order.seatNumber + ' · ' + startsAt}>{action}</a>
        </article></li>
      })}</ul>}
    </CatalogList>
    <a className="secondary route-link" href={eventsHref}>Quay lại chọn sự kiện</a>
  </section>
}
