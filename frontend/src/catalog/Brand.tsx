import { eventsHref } from '../bookings/bookingLinks'

export const brandName = 'VéPop'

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
      aria-label={footer ? brandName + ' · Trang chủ' : brandName}
      onClick={() => {
        onClick?.()
        document.documentElement.scrollTop = 0
      }}
    >
      <i />
      {brandName}
    </a>
  )
}
