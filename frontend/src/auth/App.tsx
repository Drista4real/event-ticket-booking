import { useCallback, useEffect, useRef, useState } from 'react'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { LogOut } from 'lucide-react'
import { adminHref } from '../admin/adminRoutes'
import { BookingArea } from '../bookings/BookingArea'
import { CatalogTools, type Discovery } from '../catalog/Discovery'
import { eventsHref, myBookingsHref, needsSignIn, signInHref, signInReturnHref, useBookingHash,
  type HoldConfirmation, type SignInToHold } from '../bookings/bookingLinks'
import { organizerEventsHref, organizerRouteFromHash } from '../organizer/organizerApi'
import { SignIn } from './SignIn'
import { useCapabilities } from './useCapabilities'

export function App({client}: { client: SupabaseClient }) {
  const hash = useBookingHash()
  const returnTo = useRef(eventsHref)
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const current = useRef<Session | null>(null)
  const leaving = useRef(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [resume, setResume] = useState<{href: string; choice: HoldConfirmation} | null>(null)
  useEffect(() => {
    const { data } = client.auth.onAuthStateChange((_event, next) => {
      const previous = current.current
      if (previous && next && previous.user.id !== next.user.id) setResume(null)
      current.current = next
      setSession(next)
      if (next) setNotice('')
    })
    return () => data.subscription.unsubscribe()
  }, [client])
  const leave = useCallback(async (expired: boolean) => {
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
      if (!expired && current.current?.access_token === departing) setNotice('Không thể đăng xuất. Vui lòng thử lại.')
    } finally {
      if (expired && current.current?.access_token === departing) {
        current.current = null
        setSession(null)
      }
      leaving.current = false
      setBusy(false)
    }
  }, [client])
  const token = session?.access_token
  const unauthorized = useCallback(() => {
    if (token && token === current.current?.access_token) void leave(true)
  }, [token, leave])

  useEffect(() => {
    if (session && !busy && hash === signInHref) window.location.replace(returnTo.current)
  }, [session, busy, hash])

  useEffect(() => {
    if (resume && hash !== signInHref && hash !== resume.href) setResume(null)
  }, [hash, resume])

  const clearResume = useCallback(() => setResume(null), [])

  const requestSignIn: SignInToHold = (choice, rejectedToken) => {
    if (hash !== window.location.hash || (rejectedToken && rejectedToken !== current.current?.access_token)) return
    returnTo.current = signInReturnHref(hash)
    setResume({href: returnTo.current, choice})
    window.location.hash = signInHref
    if (rejectedToken) void leave(true)
  }

  const organizerRoute = organizerRouteFromHash(hash)
  const signingIn = hash === signInHref || needsSignIn(hash) || organizerRoute !== null
  const waitingForSession = signingIn && (busy || session === undefined || (session && hash === signInHref))
  const access = session && !busy ? { userId: session.user.id, token: session.access_token, onUnauthorized: unauthorized } : undefined
  const capabilities = useCapabilities(access?.token)
  const home = !hash || hash === eventsHref
  const [discovery, setDiscovery] = useState<Discovery>({ query: '', calendar: false })
  const resetDiscovery = useCallback(() => setDiscovery({ query: '', calendar: false }), [])
  useEffect(() => { if (!home) resetDiscovery() }, [home, resetDiscovery])

  return <><header className={home ? 'home-header' : undefined}><div className="bar">
    <a className="brand" href={eventsHref} onClick={resetDiscovery}>Đặt vé</a>
    {home && <CatalogTools discovery={discovery} update={setDiscovery} />}
    {session && !busy && <nav className="bar-actions" aria-label="Tài khoản">
      {capabilities?.canOrganize && <a className="account-link" href={organizerEventsHref}
        aria-current={organizerRoute ? 'page' : undefined}>Sự kiện của tôi</a>}
      {capabilities?.canAdmin && <a className="account-link" href={adminHref}
        aria-current={hash === adminHref || hash.startsWith(adminHref + '/') ? 'page' : undefined}>Quản trị sự kiện</a>}
      <a className="account-link" href={myBookingsHref} aria-current={hash === myBookingsHref ? 'page' : undefined}>Đơn của tôi</a>
      <button className="secondary logout" aria-label="Đăng xuất" onClick={() => void leave(false)}>
        <LogOut size={18} /><span>Đăng xuất</span>
      </button>
    </nav>}
    {session === null && !signingIn && <a className="primary route-link sign-in-link" href={signInHref}
      onClick={() => { returnTo.current = signInReturnHref(hash); clearResume() }}>Đăng nhập</a>}
  </div></header><main className={home ? 'home' : undefined}>
    {waitingForSession ? <p role="status">Đang xử lý phiên đăng nhập…</p> :
      !session && signingIn ? <SignIn client={client} notice={notice}
        returnTo={hash === signInHref ? returnTo.current : eventsHref}
        choice={hash === signInHref ? resume?.choice : undefined} /> :
        <>{notice && <p role="alert">{notice}</p>}
          <BookingArea key={access?.userId ?? 'guest'} access={access} onSignIn={requestSignIn}
            discovery={discovery} resetDiscovery={resetDiscovery}
            resume={hash === resume?.href ? resume.choice : undefined} onResumeHandled={clearResume} /></>}
  </main></>
}
