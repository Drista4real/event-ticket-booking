import { useCallback, useEffect, useRef, useState } from 'react'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { Ticket } from 'lucide-react'
import { ThemeButton } from '../ThemeButton'
import { initials } from '../account/profile'
import { useAvatar } from '../account/useAvatar'
import { adminHref } from '../admin/adminRoutes'
import { BookingArea } from '../bookings/BookingArea'
import { CatalogTools, type Discovery } from '../catalog/Discovery'
import {
  accountHref,
  isAccountHref,
  eventsHref,
  myBookingsHref,
  needsSignIn,
  signInHref,
  signInReturnHref,
  useBookingHash,
  type HoldConfirmation,
  type SignInToHold,
} from '../bookings/bookingLinks'
import { organizerEventsHref, organizerRouteFromHash } from '../organizer/organizerApi'
import { brandName, Logo } from '../catalog/Brand'
import { SignIn, forgotHref, registerHref, resetHref, isAuthPage } from './SignIn'
import { useCapabilities } from './useCapabilities'

export function App({ client }: { client: SupabaseClient }) {
  const hash = useBookingHash()
  const [recovery, setRecovery] = useState<string>()
  const [compact, setCompact] = useState(false)
  useEffect(() => {
    const update = () => setCompact(window.scrollY > 40)
    update()
    window.addEventListener('scroll', update)
    return () => window.removeEventListener('scroll', update)
  }, [])
  const returnTo = useRef(eventsHref)
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const current = useRef<Session | null>(null)
  const leaving = useRef(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [resume, setResume] = useState<{ href: string; choice: HoldConfirmation } | null>(null)
  useEffect(() => {
    const { data } = client.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY' && next) {
        setRecovery(next.user.id)
        window.location.replace(resetHref)
      } else if (!next) {
        setRecovery(undefined)
      } else {
        setRecovery((id) => (id === next.user.id ? id : undefined))
      }
      const previous = current.current
      if (previous && next && previous.user.id !== next.user.id) setResume(null)
      current.current = next
      setSession(next)
      if (next) setNotice('')
    })
    return () => data.subscription.unsubscribe()
  }, [client])
  const leave = useCallback(
    async (expired: boolean) => {
      if (leaving.current) return
      const departing = current.current?.access_token
      leaving.current = true
      setBusy(true)
      setNotice(expired ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' : '')
      try {
        const { error } = await client.auth.signOut({ scope: 'local' })
        if (error) throw error
        if (!expired && current.current === null) window.location.hash = eventsHref
      } catch {
        if (!expired && current.current?.access_token === departing)
          setNotice('Không thể đăng xuất. Vui lòng thử lại.')
      } finally {
        if (expired && current.current?.access_token === departing) {
          current.current = null
          setSession(null)
        }
        leaving.current = false
        setBusy(false)
      }
    },
    [client]
  )
  const token = session?.access_token
  const unauthorized = useCallback(() => {
    if (token && token === current.current?.access_token) void leave(true)
  }, [token, leave])

  useEffect(() => {
    if (session && !busy && !recovery && isAuthPage(hash) && hash !== resetHref)
      window.location.replace(returnTo.current)
  }, [session, busy, hash, recovery])

  useEffect(() => {
    if (resume && !isAuthPage(hash) && hash !== resume.href) setResume(null)
  }, [hash, resume])

  const clearResume = useCallback(() => setResume(null), [])

  const requestSignIn: SignInToHold = (choice, rejectedToken) => {
    if (hash !== window.location.hash || (rejectedToken && rejectedToken !== current.current?.access_token)) return
    returnTo.current = signInReturnHref(hash)
    setResume({ href: returnTo.current, choice })
    window.location.hash = signInHref
    if (rejectedToken) void leave(true)
  }

  const organizerRoute = organizerRouteFromHash(hash)
  const adminPage = hash === adminHref || hash.startsWith(adminHref + '/')
  const bookingLayout = organizerRoute || adminPage ? undefined : 'buyer-page'
  const pageLayout = isAccountHref(hash) ? 'account-page' : bookingLayout
  const signingIn = isAuthPage(hash) || needsSignIn(hash) || organizerRoute !== null
  const waitingForSession =
    signingIn && (busy || session === undefined || (session && isAuthPage(hash) && hash !== resetHref))
  const access =
    session && !busy && !recovery
      ? { userId: session.user.id, token: session.access_token, onUnauthorized: unauthorized }
      : undefined
  const capabilities = useCapabilities(access?.token)
  const avatar = useAvatar(access)
  const home = !hash || hash === eventsHref
  const [discovery, setDiscovery] = useState<Discovery>({ query: '', calendar: false })
  const resetDiscovery = useCallback(() => setDiscovery({ query: '', calendar: false }), [])
  useEffect(() => {
    if (!home) resetDiscovery()
  }, [home, resetDiscovery])

  const auth = isAuthPage(hash)
  const resetting = !!recovery && session?.user.id === recovery
  function finishRecovery(success: boolean) {
    setRecovery(undefined)
    setNotice(success ? 'Đã đặt lại mật khẩu. Hãy đăng nhập với mật khẩu mới.' : '')
    window.location.replace(signInHref)
  }
  if (hash === '#/auth-error')
    return (
      <main>
        <h1>Không thể xác nhận liên kết</h1>
        <p>Liên kết có thể đã hết hạn hoặc đã được sử dụng.</p>
        <a className="primary" href={forgotHref}>
          Yêu cầu đặt lại mật khẩu
        </a>{' '}
        <a href={signInHref}>Đăng nhập</a>
      </main>
    )
  if (hash === resetHref && session !== undefined && !resetting) {
    return (
      <main>
        <h1>Liên kết không còn hiệu lực</h1>
        <a className="primary" href={session ? eventsHref : forgotHref}>
          {session ? 'Về trang chủ' : 'Yêu cầu liên kết mới'}
        </a>
      </main>
    )
  }
  if (resetting || (!session && signingIn && !waitingForSession)) {
    const mode = resetting
      ? 'reset'
      : hash === registerHref
        ? 'register'
        : hash === forgotHref
          ? 'forgot'
          : 'login'
    return (
      <div className="gplus">
        <SignIn
          key={mode}
          client={client}
          mode={mode}
          notice={mode === 'login' ? notice : ''}
          finishRecovery={finishRecovery}
          returnTo={auth ? returnTo.current : eventsHref}
          choice={auth ? resume?.choice : undefined}
        />
      </div>
    )
  }
  if (waitingForSession)
    return (
      <main>
        <p role="status">Đang xử lý phiên đăng nhập…</p>
      </main>
    )
  return (
    <div className={home ? 'gplus' : pageLayout}>
      <header className={home ? 'home-header' + (compact ? ' compact' : '') : undefined}>
        <div className={home ? 'wrap gbar' : 'bar'}>
          {home ? (
            <Logo onClick={resetDiscovery} />
          ) : (
            <a className="brand" href={eventsHref} onClick={resetDiscovery}>
              {brandName}
            </a>
          )}
          {home && <CatalogTools discovery={discovery} update={setDiscovery} />}
          {!isAccountHref(hash) && <ThemeButton />}
          {session && !busy && (
            <nav className="bar-actions" aria-label="Tài khoản">
              {capabilities?.canOrganize && (
                <a
                  className="account-link"
                  href={organizerEventsHref}
                  aria-current={organizerRoute ? 'page' : undefined}
                >
                  Sự kiện của tôi
                </a>
              )}
              {capabilities?.canAdmin && (
                <a
                  className="account-link"
                  href={adminHref}
                  aria-current={adminPage ? 'page' : undefined}
                >
                  Quản trị sự kiện
                </a>
              )}
              <a
                className="account-link orders-link"
                href={myBookingsHref}
                aria-label="Đơn của tôi"
                aria-current={hash === myBookingsHref ? 'page' : undefined}
              >
                <Ticket size={21} aria-hidden="true" />
                <span>Đơn của tôi</span>
              </a>
              <a
                className="account-link profile-link"
                href={accountHref}
                aria-label="Tài khoản của tôi"
                aria-current={isAccountHref(hash) ? 'page' : undefined}
              >
                <span aria-hidden="true">{avatar.src ? <img src={avatar.src} alt="" /> : initials(session.user)}</span>
              </a>
            </nav>
          )}
          {session === null && !busy && !signingIn && (
            <a
              className={home ? 'btn red' : 'primary route-link sign-in-link'}
              href={signInHref}
              onClick={() => {
                returnTo.current = signInReturnHref(hash)
                clearResume()
              }}
            >
              Đăng nhập
            </a>
          )}
        </div>
      </header>
      <main className={home ? 'home' : undefined}>
        {notice && <p role="alert">{notice}</p>}
        <BookingArea
          key={access?.userId ?? 'guest'}
          access={access}
          account={access && session ? { user: session.user, client, avatar, signOut: () => void leave(false) } : undefined}
          onSignIn={requestSignIn}
          discovery={discovery}
          updateDiscovery={setDiscovery}
          resume={hash === resume?.href ? resume.choice : undefined}
          onResumeHandled={clearResume}
        />
      </main>
    </div>
  )
}
