import { CatalogList, type Access } from '../api/CatalogList'
import { money, showTime } from './format'
import { bookingStatusLabels, myBookingsPath, type BookingListEntry } from './bookingList'
import { bookingHref, eventsHref } from './bookingLinks'

export function MyBookings(access: Access) {
  return <section>
    <h1 tabIndex={-1}>Đơn/vé của tôi</h1>
    <CatalogList<BookingListEntry> {...access} path={myBookingsPath} noun="danh sách đơn" empty="Bạn chưa có đơn đặt vé.">
      {orders => <ul className="booking-history" role="list">{orders.map(order => <li key={order.bookingId}>
        <h2><a href={bookingHref(order.bookingId)}>{order.eventName} · {order.seatNumber}
          <time dateTime={order.startsAt}>{showTime.format(new Date(order.startsAt))}</time>
        </a></h2>
        <dl className="receipt">
          <dt>Tình trạng</dt><dd>{bookingStatusLabels[order.status]}</dd>
          <dt>Giá đã chốt</dt><dd>{money(order.bookedPrice, order.currency)}</dd>
          <dt>Hạn giữ · Giờ Việt Nam</dt>
          <dd><time dateTime={order.expiresAt}>{showTime.format(new Date(order.expiresAt))}</time></dd>
          <dt>Vé</dt><dd>{order.ticketCount} vé</dd>
        </dl>
      </li>)}</ul>}
    </CatalogList>
    <a className="secondary route-link" href={eventsHref}>Quay lại chọn sự kiện</a>
  </section>
}
