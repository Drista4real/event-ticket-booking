import { organizerName, sessionTime } from './adminEvent'
import { SalesConfirmation, type SalesActionProps } from './SalesConfirmation'

export function ReopenSales(props: SalesActionProps) {
  const { event } = props
  if (!event.sessions.some(session => session.eligibleIfReopened)) {
    return <p>Không còn suất có thể mở bán.</p>
  }
  return <SalesConfirmation {...props} action="reopen">
    <dl className="admin-event-meta">
      <dt>Sự kiện</dt><dd>{event.name}</dd>
      <dt>Mã sự kiện</dt><dd><code>{event.eventId}</code></dd>
      <dt>Người tổ chức</dt><dd>{organizerName(event.organizer)}</dd>
    </dl>
    <p>Tình trạng sau khi mở lại · Giờ Việt Nam</p>
    <dl className="admin-event-meta admin-reopen-sessions">
      {event.sessions.map(session => {
        const startsAt = new Date(session.startsAt)
        const unavailable = startsAt <= new Date(event.asOf) ? 'Đã đến giờ bắt đầu' : 'Suất đã đóng bán'
        return <div key={session.sessionId}>
          <dt><time dateTime={session.startsAt}>{sessionTime.format(startsAt)}</time></dt>
          <dd>{session.eligibleIfReopened ? 'Có thể nhận khách' : unavailable}</dd>
        </div>
      })}
    </dl>
  </SalesConfirmation>
}
