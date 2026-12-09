import { SalesConfirmation, type SalesActionProps } from './SalesConfirmation'

export function StopSales(props: SalesActionProps) {
  const { event } = props
  return <SalesConfirmation {...props} action="stop">
    <dl className="admin-event-meta">
      <dt>Sự kiện</dt><dd>{event.name}</dd>
      <dt>Mã sự kiện</dt><dd><code>{event.eventId}</code></dd>
    </dl>
    <p>{event.sessions.length} suất sẽ ngừng nhận lượt giữ ghế mới.</p>
  </SalesConfirmation>
}
