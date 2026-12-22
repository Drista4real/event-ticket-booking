import { useState, useRef, type FormEvent } from 'react'
import type { AuthError, SupabaseClient, User, UserAttributes } from '@supabase/supabase-js'
import { BadgeCheck, Check, Eye, EyeOff, LockKeyhole, Mail, MapPin, Pencil, Phone, UserRound } from 'lucide-react'
import { profileOf, validPhone } from './profile'

export interface AccountProps {
  client: SupabaseClient
  user: User
}

function errorMessage(error: AuthError) {
  if (error.status === 429) return 'Bạn vừa gửi yêu cầu. Hãy đợi một lát rồi thử lại.'
  switch (error.code) {
    case 'invalid_credentials':
    case 'current_password_invalid':
      return 'Mật khẩu hiện tại chưa đúng.'
    case 'weak_password':
      return 'Hãy dùng mật khẩu mạnh hơn, có chữ hoa, chữ số và ký tự đặc biệt.'
    case 'same_password':
      return 'Hãy dùng mật khẩu khác với mật khẩu hiện tại.'
    case 'reauthentication_needed':
    case 'session_not_found':
      return 'Vui lòng đăng nhập lại trước khi thay đổi.'
    default:
      return 'Không lưu được thay đổi. Vui lòng thử lại.'
  }
}

function useAccountUpdate({ client, user }: AccountProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  function clear() {
    setError('')
    setSuccess('')
  }
  async function update(attributes: UserAttributes, message: string) {
    if (busy) return false
    setBusy(true)
    clear()
    try {
      const { data } = await client.auth.getSession()
      if (data.session?.user.id !== user.id) {
        setError('Phiên đăng nhập đã thay đổi. Hãy tải lại trang.')
        return false
      }
      const { error } = await client.auth.updateUser(attributes)
      if (error) {
        setError(errorMessage(error))
        return false
      }
      setSuccess(message)
      return true
    } catch {
      setError('Không thể kết nối. Vui lòng thử lại.')
      return false
    } finally {
      setBusy(false)
    }
  }
  const feedback = error ? (
    <p role="alert">{error}</p>
  ) : success ? (
    <p role="status" className="account-success">
      <Check size={18} />
      {success}
    </p>
  ) : null
  return { busy, clear, setError, update, feedback }
}

function Email({ user }: { user: User }) {
  return (
    <div>
      <dt>
        <Mail size={16} /> Email
        {user.email_confirmed_at && (
          <span>
            <BadgeCheck size={16} /> Đã xác nhận
          </span>
        )}
      </dt>
      <dd>{user.email || 'Chưa cập nhật'}</dd>
    </div>
  )
}

export function PersonalInfo(props: AccountProps) {
  const { user } = props
  const profile = profileOf(user)
  const [editing, setEditing] = useState(false)
  const edit = useRef<HTMLButtonElement>(null)
  const { busy, clear, setError, update, feedback } = useAccountUpdate(props)
  function close() {
    setEditing(false)
    requestAnimationFrame(() => edit.current?.focus())
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const value = (key: string) => String(fields.get(key) ?? '').trim()
    const full_name = value('full_name'),
      contact_phone = value('contact_phone'),
      city = value('city')
    if (!full_name) {
      setError('Hãy nhập họ và tên.')
      form.querySelector<HTMLInputElement>('[name=full_name]')?.focus()
      return
    }
    if (!validPhone(contact_phone)) {
      setError('Số điện thoại cần có từ 8 đến 15 chữ số.')
      form.querySelector<HTMLInputElement>('[name=contact_phone]')?.focus()
      return
    }
    if (await update({ data: { full_name, contact_phone, city } }, 'Đã lưu thông tin cá nhân.')) close()
  }

  return (
    <section className="account-panel">
      <div className="account-heading">
        <h2>{editing ? 'Chỉnh sửa hồ sơ' : 'Thông tin cá nhân'}</h2>
        {!editing && (
          <button
            ref={edit}
            className="secondary"
            onClick={() => {
              clear()
              setEditing(true)
            }}
          >
            <Pencil size={16} /> Chỉnh sửa
          </button>
        )}
      </div>
      {editing ? (
        <form onSubmit={save} onInput={clear} noValidate>
          <fieldset className="profile-fields" disabled={busy}>
            <label>
              Họ và tên
              <input
                name="full_name"
                autoFocus
                required
                autoComplete="name"
                defaultValue={profile.full_name}
                maxLength={120}
              />
            </label>
            <dl>
              <Email user={user} />
            </dl>
            <label>
              Số điện thoại
              <input
                type="tel"
                autoComplete="tel"
                name="contact_phone"
                defaultValue={profile.contact_phone}
                maxLength={24}
                placeholder="Không bắt buộc"
              />
            </label>
            <label>
              Thành phố
              <input
                name="city"
                autoComplete="address-level2"
                defaultValue={profile.city}
                maxLength={80}
                placeholder="Không bắt buộc"
              />
            </label>
          </fieldset>
          {feedback}
          <div className="account-submit">
            <button
              type="button"
              disabled={busy}
              className="secondary"
              onClick={() => {
                clear()
                close()
              }}
            >
              Hủy
            </button>
            <button type="submit" className="primary" disabled={busy}>
              {busy ? 'Đang lưu…' : 'Lưu thay đổi'}
            </button>
          </div>
        </form>
      ) : (
        <>
          <dl className="profile-fields">
            <div>
              <dt>
                <UserRound size={16} />
                Họ và tên
              </dt>
              <dd>{profile.full_name || 'Chưa cập nhật'}</dd>
            </div>
            <Email user={user} />
            <div>
              <dt>
                <Phone size={16} />
                Số điện thoại
              </dt>
              <dd>{profile.contact_phone || 'Chưa cập nhật'}</dd>
            </div>
            <div>
              <dt>
                <MapPin size={16} />
                Thành phố
              </dt>
              <dd>{profile.city || 'Chưa cập nhật'}</dd>
            </div>
          </dl>
          {feedback}
        </>
      )}
    </section>
  )
}

function PasswordField({ label, name }: { label: string; name: string }) {
  const [visible, toggle] = useState(false)
  return (
    <div>
      <label htmlFor={name}>{label}</label>
      <div className="secret-input">
        <LockKeyhole size={17} />
        <input
          name={name}
          id={name}
          required
          type={visible ? 'text' : 'password'}
          autoComplete={name === 'current' ? 'current-password' : 'new-password'}
        />
        <button
          type="button"
          aria-label={'Hiện ' + label.toLowerCase()}
          aria-pressed={visible}
          onClick={() => toggle(!visible)}
        >
          {visible ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </div>
    </div>
  )
}

export function Security(props: AccountProps) {
  const { busy, clear, setError, update, feedback } = useAccountUpdate(props)
  const [revision, resetFields] = useState(0)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const current_password = String(fields.get('current') ?? ''),
      password = String(fields.get('password') ?? '')
    function invalid(name: string, message: string) {
      setError(message)
      form.querySelector<HTMLInputElement>('#' + name)?.focus()
    }
    if (!current_password) return invalid('current', 'Nhập mật khẩu hiện tại.')
    if (password.length < 8) return invalid('password', 'Mật khẩu mới cần ít nhất 8 ký tự.')
    if (password === current_password) return invalid('password', 'Hãy dùng mật khẩu khác với mật khẩu hiện tại.')
    if (password !== fields.get('confirm')) return invalid('confirm', 'Hai mật khẩu mới chưa khớp.')
    if (await update({ current_password, password }, 'Đã đổi mật khẩu.')) resetFields(revision + 1)
  }
  return (
    <section className="account-panel">
      <h2>Đổi mật khẩu</h2>
      <p>Dùng ít nhất 8 ký tự và chọn mật khẩu khác với mật khẩu hiện tại.</p>
      <form onSubmit={submit} onInput={clear} noValidate>
        <input type="hidden" name="username" autoComplete="username" value={props.user.email ?? ''} />
        <fieldset className="account-passwords" key={revision} disabled={busy}>
          <PasswordField name="current" label="Mật khẩu hiện tại" />
          <PasswordField name="password" label="Mật khẩu mới" />
          <PasswordField name="confirm" label="Xác nhận mật khẩu mới" />
        </fieldset>
        {feedback}
        <button type="submit" className="primary" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Đổi mật khẩu'}
        </button>
      </form>
    </section>
  )
}
