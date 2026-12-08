import { useCallback, useEffect, useRef, useState } from 'react'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { BookingArea } from '../bookings/BookingArea'
import { eventsHref, myBookingsHref, needsSignIn, signInHref, useBookingHash } from '../bookings/bookingLinks'
import { SignIn } from './SignIn'

export function App({client}: { client: SupabaseClient }) {
  const hash = useBookingHash()
  const returnTo = useRef(eventsHref)
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const current = useRef<Session | null>(null)
  const leaving = useRef(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    const { data } = client.auth.onAuthStateChange((_event, next) => {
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
    if (session && hash === signInHref) window.location.replace(returnTo.current)
  }, [session, hash])

  function requestSignIn() {
    returnTo.current = hash || eventsHref
    window.location.hash = signInHref
  }

  const signingIn = hash === signInHref || needsSignIn(hash)
  const waitingForSession = signingIn && (busy || session === undefined || (session && hash === signInHref))
  const access = session && !busy ? { userId: session.user.id, token: session.access_token, onUnauthorized: unauthorized } : undefined

  return <><header><div className="bar"><a className="brand" href={eventsHref}>Đặt vé</a>
    {session && !busy && <nav className="bar-actions" aria-label="Tài khoản">
      <a className="account-link" href={myBookingsHref} aria-current={hash === myBookingsHref ? 'page' : undefined}>Đơn/vé của tôi</a>
      <button className="secondary" onClick={() => void leave(false)}>Đăng xuất</button>
    </nav>}
    {session === null && !signingIn && <a className="secondary route-link" href={signInHref}
      onClick={() => { returnTo.current = hash || eventsHref }}>Đăng nhập</a>}
  </div></header><main>
    {waitingForSession ? <p role="status">Đang xử lý phiên đăng nhập…</p> :
      !session && signingIn ? <SignIn client={client} notice={notice} /> :
        <>{notice && <p role="alert">{notice}</p>}
          <BookingArea key={access?.userId ?? 'guest'} access={access} onSignIn={requestSignIn} /></>}
  </main></>
}
