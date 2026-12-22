import { eventsHref } from '../bookings/bookingLinks'

export function Logo({
  dark = false,
  footer = false,
  onClick,
}: {
  dark?: boolean
  footer?: boolean
  onClick?: () => void
}) {
  return (
    <a
      href={eventsHref}
      className={'logo' + (dark ? ' inverse' : '')}
      aria-label={footer ? 'Đặt vé · Trang chủ' : 'Đặt vé'}
      onClick={() => {
        onClick?.()
        document.documentElement.scrollTop = 0
      }}
    >
      <i />
      Đặt vé
    </a>
  )
}
