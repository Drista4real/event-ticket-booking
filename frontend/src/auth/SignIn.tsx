import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { showTime } from '../bookings/format'
import type { HoldConfirmation } from '../bookings/bookingLinks'
import { ArrowLeft, ArrowRight } from 'lucide-react'

export function SignIn({ client, notice, returnTo, choice }: {
  client: SupabaseClient, notice: string, returnTo: string, choice?: HoldConfirmation
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const submitting = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [visiblePassword, setVisiblePassword] = useState(false)
  useEffect(() => { heading.current?.focus() }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return
    submitting.current = true
    const fields = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      const { error } = await client.auth.signInWithPassword({
        email: String(fields.get('email')).trim(), password: String(fields.get('password'))
      })
      if (!error) return
      if (error.name === 'AuthRetryableFetchError') setError('Không thể kết nối. Vui lòng thử lại.')
      else if (error.code === 'invalid_credentials' || error.status === 400) setError('Email hoặc mật khẩu chưa đúng.')
      else setError('Không thể đăng nhập. Vui lòng thử lại.')
    } catch {
      setError('Không thể kết nối. Vui lòng thử lại.')
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }
  return <section className="login">
    <div className="login-art" aria-hidden="true" />
    <div className="login-content">
      <a className="catalog-back" href={returnTo}><ArrowLeft size={18} />{choice ? 'Quay lại chọn ghế' : 'Quay lại'}</a>
      <h1 ref={heading} tabIndex={-1}>{choice ? 'Đăng nhập để giữ ghế' : 'Đăng nhập'}</h1>
      {choice && <div className="sign-in-choice">
        <div><strong>{choice.eventName}</strong>
          <time dateTime={choice.startsAt}>{showTime.format(new Date(choice.startsAt))}</time>
        </div>
        <div><span>Ghế đang chọn</span><strong>{choice.seatNumber}</strong></div>
      </div>}
      {notice && <p role="status">{notice}</p>}
      <form onSubmit={submit} aria-busy={busy} aria-describedby={error ? 'signin-error' : undefined}>
        <label htmlFor="email">Email</label>
        <input id="email" type="email" name="email" autoComplete="username" autoCapitalize="none"
          spellCheck={false} enterKeyHint="next" required />
        <label htmlFor="password">Mật khẩu</label>
        <div className="password-field">
          <input id="password" type={visiblePassword ? 'text' : 'password'} name="password"
            autoComplete="current-password" enterKeyHint="go" required />
          <button className="password-toggle" type="button" aria-label="Hiện mật khẩu" aria-pressed={visiblePassword}
            onClick={() => setVisiblePassword(value => !value)}>{visiblePassword ? 'Ẩn' : 'Hiện'}</button>
        </div>
        {error && <p id="signin-error" role="alert">{error}</p>}
        <button type="submit" className="primary" disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}<ArrowRight size={20} /></button>
      </form>
    </div>
  </section>
}
