import { useCallback, useEffect, useRef, useState } from 'react'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { BookingArea } from '../bookings/BookingArea'
import { eventsHref } from '../bookings/bookingLinks'
import { SignIn } from './SignIn'

export function App({client}: { client: SupabaseClient }) {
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

  return <><header><div className="bar"><span className="brand">Vé sự kiện</span>
    {session && !busy && <button className="secondary" onClick={() => void leave(false)}>Đăng xuất</button>}
  </div></header><main>
    {busy || session === undefined ? <p role="status">Đang xử lý phiên đăng nhập…</p> :
      session ? <>{notice && <p role="alert">{notice}</p>}
        <BookingArea key={session.user.id} userId={session.user.id} token={session.access_token} onUnauthorized={unauthorized} /></> :
        <SignIn client={client} notice={notice} />}
  </main></>
}
