import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { SupabaseClient, AuthError } from '@supabase/supabase-js'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Inbox,
  KeyRound,
  LockKeyhole,
  Mail,
  MailCheck,
  Ticket,
  UserRound,
} from 'lucide-react'
import { showTime } from '../bookings/format'
import { eventsHref, signInHref, type HoldConfirmation } from '../bookings/bookingLinks'
import { brandName, Logo } from '../catalog/Brand'
import { ThemeButton } from '../ThemeButton'

export const registerHref = '#/register'
export const forgotHref = '#/forgot-password'
export const resetHref = '#/reset-password'
export const isAuthPage = (hash: string) => [signInHref, registerHref, forgotHref, resetHref].includes(hash)
const copy = {
  login: ['Đăng nhập', 'Xem vé, sự kiện đã lưu và những cuộc hẹn sắp tới.', 'Đăng nhập'],
  register: ['Tạo tài khoản', 'Lưu sự kiện yêu thích và quản lý vé ở một nơi.', 'Đăng ký'],
  forgot: ['Quên mật khẩu?', 'Nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu.', 'Gửi liên kết'],
  reset: ['Đặt mật khẩu mới', 'Chọn mật khẩu mới cho tài khoản của bạn.', 'Lưu mật khẩu'],
}
type Mode = keyof typeof copy
type FieldName = 'name' | 'email' | 'password' | 'confirm'
type Errors = Partial<Record<FieldName, string>>
const googleEnabled = import.meta.env.VITE_ENABLE_GOOGLE_AUTH === 'true'
const redirectTo = window.location.origin + '/'

function Google() {
  return (
    <svg height="20" width="20" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.6 12.2c0-.8-.1-1.6-.2-2.2H12v4.2h6c-.3 1.4-1.1 2.6-2.3 3.4l3.6 2.7c2.1-2 3.3-4.8 3.3-8.1Z"
      />
      <path
        fill="#34A853"
        d="M12 23c3 0 5.6-1 7.3-2.7l-3.6-2.7c-1 .7-2.3 1.1-3.7 1.1-2.9 0-5.4-2-6.3-4.6L2 17a11 11 0 0 0 10 6Z"
      />
      <path fill="#FBBC05" d="M5.7 14.1a6.8 6.8 0 0 1 0-4.2L2 7a11 11 0 0 0 0 10Z" />
      <path
        fill="#EA4335"
        d="M12 5.3c1.7 0 3.2.6 4.3 1.7l3.2-3.2A11 11 0 0 0 2 7l3.7 2.9c.9-2.7 3.4-4.6 6.3-4.6Z"
      />
    </svg>
  )
}

function Field({
  label,
  name,
  autoComplete,
  hint,
  error,
  extra,
  onChange,
}: {
  label: string
  name: FieldName
  autoComplete: string
  hint: string
  error?: string
  extra?: ReactNode
  onChange: (value: string) => void
}) {
  const [visible, setVisible] = useState(false)
  const password = name === 'password' || name === 'confirm'
  const Icon = password ? LockKeyhole : name === 'name' ? UserRound : Mail
  return (
    <div className="field">
      <div className="fieldlabel">
        <label htmlFor={name}>{label}</label>
        {extra}
      </div>
      <div className={'control ' + (error ? 'bad' : '')}>
        <Icon size={18} />
        <input
          id={name}
          name={name}
          required
          aria-invalid={!!error}
          aria-describedby={error ? name + '-error' : undefined}
          autoComplete={autoComplete}
          autoCapitalize={name === 'name' ? 'words' : 'none'}
          spellCheck={false}
          maxLength={name === 'name' ? 120 : undefined}
          type={password && !visible ? 'password' : name === 'email' ? 'email' : 'text'}
          onChange={(e) => onChange(e.target.value)}
          placeholder={hint}
        />
        {password && (
          <button
            type="button"
            className="circle"
            aria-label={'Hiện ' + label.toLowerCase()}
            aria-pressed={visible}
            onClick={() => setVisible(!visible)}
          >
            {visible ? <EyeOff size={19} /> : <Eye size={19} />}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" id={name + '-error'}>
          {error}
        </p>
      )}
    </div>
  )
}

function message(error: AuthError, mode: Mode) {
  if (error.name === 'AuthRetryableFetchError') return 'Không thể kết nối. Vui lòng thử lại.'
  if (error.status === 429) return 'Bạn vừa gửi yêu cầu. Hãy đợi một lát rồi thử lại.'
  if (error.code === 'email_not_confirmed') return 'Hãy mở email xác nhận tài khoản trước khi đăng nhập.'
  if (error.code === 'weak_password')
    return 'Mật khẩu chưa đủ mạnh. Hãy thử thêm chữ hoa, chữ số và ký tự đặc biệt.'
  if (error.code === 'same_password') return 'Hãy chọn mật khẩu khác với mật khẩu cũ.'
  if (error.code === 'signup_disabled') return 'Đăng ký đang tạm đóng. Vui lòng thử lại sau.'
  if (mode === 'login' && (error.code === 'invalid_credentials' || error.status === 400))
    return 'Email hoặc mật khẩu chưa đúng.'
  if (mode === 'reset' && (error.status === 401 || error.status === 403))
    return 'Liên kết đã hết hạn. Hãy yêu cầu liên kết mới.'
  return 'Không thể hoàn tất yêu cầu. Vui lòng thử lại.'
}

export function SignIn({
  client,
  notice,
  returnTo,
  choice,
  mode,
  finishRecovery,
}: {
  client: SupabaseClient
  notice: string
  returnTo: string
  choice?: HoldConfirmation
  mode: Mode
  finishRecovery: (success: boolean) => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const submitting = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [sent, setSent] = useState('')
  const [resent, setResent] = useState(false)
  const [length, setLength] = useState(0)
  const [retryAt, setRetryAt] = useState(0)
  const [delay, setDelay] = useState(0)
  const [changed, setChanged] = useState(false)
  const login = mode === 'login',
    create = mode === 'register',
    reset = mode === 'reset',
    forgot = mode === 'forgot'
  const [title, intro, action] = copy[mode]
  useEffect(() => {
    heading.current?.focus()
  }, [sent, changed])
  useEffect(() => {
    if (!retryAt) return
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000))
      setDelay(remaining)
      if (!remaining) setRetryAt(0)
    }
    const timer = window.setInterval(tick, 1000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [retryAt])

  function showInbox(email: string) {
    setResent(Boolean(sent))
    setDelay(60)
    setRetryAt(Date.now() + 60_000)
    setSent(email)
  }

  async function run(task: () => Promise<void>) {
    if (submitting.current) return
    submitting.current = true
    setBusy(true)
    setError('')
    try {
      await task()
    } catch {
      setError('Không thể kết nối. Vui lòng thử lại.')
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }
  async function endSession(success: boolean) {
    const { error } = await client.auth.signOut({ scope: 'local' })
    if (error) {
      setError('Chưa thể đóng phiên khôi phục. Vui lòng thử lại.')
      return
    }
    finishRecovery(success)
  }
  async function send(email: string) {
    const { error } = create
      ? await client.auth.resend({ type: 'signup', email, options: { emailRedirectTo: redirectTo } })
      : await client.auth.resetPasswordForEmail(email, { redirectTo })
    if (error && error.code !== 'user_not_found') {
      setError(message(error, mode))
      return
    }
    showInbox(email)
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const data = new FormData(form)
    const name = String(data.get('name') ?? '').trim(),
      email = String(data.get('email') ?? '').trim(),
      password = String(data.get('password') ?? '')
    const invalid: Errors = {}
    if (create && !name) invalid.name = 'Nhập họ và tên của bạn.'
    if (!reset && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      invalid.email = 'Nhập email hợp lệ, ví dụ an@example.com.'
    if (login && !password) invalid.password = 'Nhập mật khẩu.'
    if (create || reset) {
      if (password.length < 8) invalid.password = 'Dùng ít nhất 8 ký tự.'
      if (password !== data.get('confirm')) invalid.confirm = 'Hai mật khẩu chưa khớp.'
    }
    setErrors(invalid)
    const first = Object.keys(invalid)[0]
    if (first) {
      setError('')
      form.querySelector<HTMLInputElement>('#' + first)?.focus()
      return
    }
    void run(async () => {
      if (forgot) return send(email)
      if (reset) {
        const { error } = await client.auth.updateUser({ password })
        if (error) {
          setError(message(error, mode))
          return
        }
        setChanged(true)
        return endSession(true)
      }
      if (create) {
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: { data: { full_name: name }, emailRedirectTo: redirectTo },
        })
        if (error && error.code !== 'user_already_exists') {
          setError(message(error, mode))
          return
        }
        if (!data.session) showInbox(email)
        return
      }
      const { error } = await client.auth.signInWithPassword({ email, password })
      if (error) setError(message(error, mode))
    })
  }
  function google() {
    void run(async () => {
      const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } })
      if (error) setError('Không thể mở đăng nhập Google. Hãy thử dùng email.')
    })
  }
  function field(name: FieldName, label: string, hint: string, autoComplete: string, extra?: ReactNode) {
    return (
      <Field
        {...{ name, label, hint, autoComplete, extra }}
        error={errors[name]}
        onChange={(v) => {
          if (name === 'password') setLength(v.length)
          setErrors((prev) => ({
            ...prev,
            [name]: undefined,
            ...(name === 'password' ? { confirm: undefined } : {}),
          }))
        }}
      />
    )
  }
  const back = login ? returnTo : signInHref
  return (
    <main className="auth">
      <div className="authart">
        <span className="art">
          <span className="bg-festival" />
        </span>
        <div className="confetti" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <i key={n} style={{ left: 12 + n * 14 + '%', animationDelay: -n * 2.4 + 's' }} />
          ))}
        </div>
        <div className="art-top">
          {reset ? (
            <span className="logo inverse">
              <i />
              {brandName}
            </span>
          ) : (
            <Logo dark />
          )}
          <span>
            <Ticket size={17} />
            Vé điện tử
          </span>
        </div>
        <div className="art-foot">
          <h2>
            {choice ? 'Còn một bước nữa.' : create ? 'Hẹn nhau ở hàng ghế đầu.' : 'Hẹn gặp bạn dưới ánh đèn.'}
          </h2>
          <div className="pass" aria-hidden="true">
            <div className="passArt">
              <span className="art">
                <span className="bg-live" />
              </span>
            </div>
            <div>
              <strong>Đêm nhạc Ánh Dương</strong>
              <p>Âm nhạc trực tiếp · Vé điện tử</p>
            </div>
            <span className="barcode" />
          </div>
        </div>
      </div>
      <div className={'account ' + (create ? 'signup' : '')}>
        <div className="account-nav">
          {reset ? (
            <button disabled={busy} onClick={() => void run(() => endSession(changed))}>
              <ArrowLeft size={18} />
              Về đăng nhập
            </button>
          ) : (
            <a href={back}>
              <ArrowLeft size={18} />
              {login
                ? choice
                  ? 'Quay lại chọn ghế'
                  : back === eventsHref
                    ? 'Trang chủ'
                    : 'Quay lại'
                : 'Đăng nhập'}
            </a>
          )}
          <ThemeButton />
        </div>
        <div className="box" key={sent || mode}>
          {(forgot || sent || reset) && (
            <i className="round">
              {sent ? <MailCheck size={28} /> : changed ? <CheckCircle2 size={28} /> : <KeyRound size={28} />}
            </i>
          )}
          <h1 ref={heading} tabIndex={-1}>
            {sent
              ? create
                ? 'Xác nhận email'
                : 'Kiểm tra email'
              : changed
                ? 'Đã đặt lại mật khẩu'
                : choice && login
                  ? 'Đăng nhập để giữ ghế'
                  : title}
          </h1>
          <p className="lead">
            {sent ? (
              <>
                Nếu địa chỉ <strong>{sent}</strong>{' '}
                {create
                  ? 'có thể đăng ký, bạn sẽ nhận được thư xác nhận tài khoản.'
                  : 'đã đăng ký, bạn sẽ nhận được liên kết đặt lại mật khẩu.'}
              </>
            ) : changed ? (
              'Đăng nhập lại bằng mật khẩu mới.'
            ) : (
              intro
            )}
          </p>
          {choice && !sent && (
            <div className="sign-in-choice">
              <div>
                <strong>{choice.eventName}</strong>
                <time dateTime={choice.startsAt}>{showTime.format(new Date(choice.startsAt))}</time>
              </div>
              <div>
                <span>Ghế đang chọn</span>
                <strong>{choice.seatNumber}</strong>
              </div>
            </div>
          )}
          {notice && <p role="status">{notice}</p>}
          {sent ? (
            <>
              <div className="mail-tip" role="note" aria-label="Tìm email">
                <Inbox size={22} aria-hidden="true" />
                <div>
                  <strong>Chưa thấy email?</strong>
                  <p>
                    Tìm email {create ? 'xác nhận đăng ký' : 'đặt lại mật khẩu'} của <strong>{brandName}</strong>{' '}
                    trong mục <strong>Thư rác (Spam)</strong>. Nếu vẫn chưa thấy, hãy kiểm tra lại địa chỉ email
                    hoặc yêu cầu gửi lại.
                  </p>
                </div>
              </div>
              <p className="mail-feedback" role="status">
                {busy ? 'Đang gửi yêu cầu…' : resent && !error ? 'Đã nhận yêu cầu gửi lại email.' : ''}
              </p>
              <a className="btn red" href={signInHref}>
                Về đăng nhập <ArrowRight size={20} />
              </a>
              <div className="cross">
                <button
                  className="textbtn"
                  disabled={busy || delay > 0}
                  onClick={() => void run(() => send(sent))}
                >
                  {delay ? 'Gửi lại sau ' + delay + 's' : 'Gửi lại email'}
                </button>
                <button
                  disabled={busy}
                  onClick={() => {
                    setSent('')
                    setResent(false)
                    setRetryAt(0)
                    setDelay(0)
                    setError('')
                    setLength(0)
                  }}
                >
                  Dùng email khác
                </button>
              </div>
            </>
          ) : changed ? (
            <button className="btn red" disabled={busy} onClick={() => void run(() => endSession(true))}>
              Về đăng nhập
            </button>
          ) : (
            <form
              noValidate
              onSubmit={submit}
              aria-busy={busy}
              aria-describedby={error ? 'account-error' : undefined}
            >
              {(login || create) && googleEnabled && !choice && (
                <>
                  <button type="button" disabled={busy} className="btn outline google" onClick={google}>
                    <Google />
                    Tiếp tục với Google
                  </button>
                  <div className="or">
                    <span>hoặc dùng email</span>
                  </div>
                </>
              )}
              {create && field('name', 'Họ và tên', 'Nguyễn Minh An', 'name')}
              {!reset && field('email', 'Email', 'ban@example.com', login ? 'username' : 'email')}
              {!forgot &&
                field(
                  'password',
                  reset ? 'Mật khẩu mới' : 'Mật khẩu',
                  login ? 'Nhập mật khẩu' : 'Ít nhất 8 ký tự',
                  login ? 'current-password' : 'new-password',
                  login ? <a href={forgotHref}>Quên mật khẩu?</a> : null
                )}
              {(create || reset) && (
                <>
                  {length > 0 && (
                    <div className={'strength s' + (length < 8 ? 1 : 3)}>
                      <i />
                      <i />
                      <i />
                      <small>{length < 8 ? 'Quá ngắn' : 'Đủ dài'}</small>
                    </div>
                  )}
                  {field('confirm', 'Xác nhận mật khẩu', 'Nhập lại mật khẩu', 'new-password')}
                </>
              )}
              <button type="submit" className="btn red submit" disabled={busy}>
                {busy ? (
                  <>
                    <span className="spin" />
                    {login ? 'Đang đăng nhập…' : 'Đang xử lý…'}
                  </>
                ) : (
                  <>
                    {action}
                    <ArrowRight size={20} />
                  </>
                )}
              </button>
            </form>
          )}
          {error && (
            <p id="account-error" role="alert">
              {error}
            </p>
          )}
          {!sent && !reset && (
            <p className="cross">
              {login ? 'Chưa có tài khoản?' : create ? 'Đã có tài khoản?' : 'Đã nhớ mật khẩu?'}{' '}
              <a href={login ? registerHref : signInHref}>{login ? 'Đăng ký ngay' : 'Đăng nhập'}</a>
            </p>
          )}
        </div>
        <div className="legal">
          {!reset && <a href={eventsHref}>Khám phá sự kiện</a>}
          <span>{brandName} · {new Date().getFullYear()}</span>
        </div>
      </div>
    </main>
  )
}
