import { useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'

export function SignIn({ client, notice }: { client: SupabaseClient, notice: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      const { error } = await client.auth.signInWithPassword({
        email: String(fields.get('email')).trim(), password: String(fields.get('password'))
      })
      if (error) setError(error.code === 'invalid_credentials' || error.status === 400
        ? 'Email hoặc mật khẩu chưa đúng.' : 'Không thể đăng nhập. Vui lòng thử lại.')
    } catch {
      setError('Không thể kết nối. Vui lòng thử lại.')
    } finally {
      setBusy(false)
    }
  }
  return <section className="login">
    <h1>Đăng nhập</h1>
    <p>Dùng tài khoản khách của bạn để chọn sự kiện và suất diễn.</p>
    {notice && <p role="status">{notice}</p>}
    <form onSubmit={submit}>
      <label htmlFor="email">Email</label>
      <input id="email" type="email" name="email" autoComplete="username" autoCapitalize="none" required />
      <label htmlFor="password">Mật khẩu</label>
      <input id="password" type="password" name="password" autoComplete="current-password" required />
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="primary" disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
    </form>
  </section>
}
