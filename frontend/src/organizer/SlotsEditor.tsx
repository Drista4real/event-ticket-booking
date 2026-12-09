import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import type { Access } from '../api/CatalogList'
import { money } from '../bookings/format'
import { organizerFetch, organizerRequest, OrganizerRequestError, type OrganizerSlot } from './organizerApi'
import type { PublishIssue } from './PublishEvent'

const vnOffset = 7 * 60 * 60 * 1000
const fields = [
  { name: 'startsAt', label: 'Ngày giờ', type: 'datetime-local', hint: 'Giờ Việt Nam (UTC+7).' },
  { name: 'seatCount', label: 'Số ghế', type: 'text', hint: '' },
  { name: 'priceVnd', label: 'Giá vé (VND)', type: 'text', hint: 'Nhập số nguyên, ví dụ 150000.' }
] as const

type Field = typeof fields[number]['name']
type SlotErrors = Partial<Record<Field, string>>
const invalidMessage: Record<Field, string> = {
  startsAt: 'Nhập ngày giờ hợp lệ.',
  seatCount: 'Nhập số ghế là số nguyên trong phạm vi cho phép.',
  priceVnd: 'Nhập giá VND bằng số nguyên tối đa 17 chữ số.'
}

function localTime(startsAt?: string | null) {
  return startsAt ? new Date(Date.parse(startsAt) + vnOffset).toISOString().slice(0, 16) : ''
}

function titleFor(startsAt: string | null) {
  if (!startsAt) return 'Suất chưa có giờ'
  const time = localTime(startsAt)
  return time.slice(11) + ' · ' + time.slice(8, 10) + '/' + time.slice(5, 7) + '/' + time.slice(0, 4)
}

function seatSummary(count: number | null) {
  if (count === null) return 'Chưa nhập số ghế'
  if (count <= 0) return 'Chưa có ghế'
  const range = count === 1 ? 'A01' : 'A01–A' + String(count).padStart(2, '0')
  return count.toLocaleString('vi-VN') + ' ghế · ' + range
}

function slotTime(slot: OrganizerSlot) {
  return slot.startsAt ? Date.parse(slot.startsAt) : Infinity
}

function SlotForm({ access, path, slot, onSaved, onCancel }: {
  access: Access, path: string, slot?: OrganizerSlot, onSaved: (slot: OrganizerSlot) => void, onCancel: () => void
}) {
  const id = useId()
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<SlotErrors>({})
  const [failure, setFailure] = useState('')
  const active = useRef<AbortController | null>(null)
  const focusError = useRef<HTMLElement | null>(null)
  const initial = {
    startsAt: localTime(slot?.startsAt),
    seatCount: slot?.seatCount?.toString() ?? '',
    priceVnd: slot?.priceVnd ?? ''
  }

  useEffect(() => () => active.current?.abort(), [])
  useEffect(() => {
    focusError.current?.focus()
    focusError.current = null
  }, [errors])

  function markErrors(form: HTMLFormElement, next: SlotErrors) {
    const first = fields.find(field => next[field.name])
    focusError.current = first ? form.querySelector('[name="' + first.name + '"]') : null
    setErrors(next)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (active.current) return
    setFailure('')
    const form = event.currentTarget
    const values = new FormData(form)
    const time = String(values.get('startsAt') ?? '')
    const instant = time ? new Date(time + '+07:00') : null
    const seatText = String(values.get('seatCount') ?? '').trim()
    const seats = seatText ? Number(seatText) : null
    const priceVnd = String(values.get('priceVnd') ?? '').trim() || null
    const next: SlotErrors = {}
    if (instant && !Number.isFinite(instant.getTime())) next.startsAt = invalidMessage.startsAt
    if (seats !== null && (!/^-?\d+$/.test(seatText) || seats < -2147483648 || seats > 2147483647)) {
      next.seatCount = invalidMessage.seatCount
    }
    if (priceVnd && !/^-?\d{1,17}$/.test(priceVnd)) next.priceVnd = invalidMessage.priceVnd
    markErrors(form, next)
    if (Object.keys(next).length) return

    const data = {
      startsAt: slot && time === initial.startsAt ? slot.startsAt : (instant?.toISOString() ?? null),
      seatCount: seats,
      priceVnd
    }
    const request = new AbortController()
    active.current = request
    setBusy(true)
    try {
      const target = slot ? path + '/' + encodeURIComponent(slot.id) : path
      const saved = await organizerRequest<OrganizerSlot>(target, access.token, request.signal, {
        method: slot ? 'PATCH' : 'POST', data
      })
      if (!request.signal.aborted) onSaved(saved)
    } catch (error) {
      if (request.signal.aborted) return
      if (error instanceof OrganizerRequestError && error.status === 401) {
        access.onUnauthorized()
        return
      }
      const field = fields.find(item => error instanceof OrganizerRequestError && error.field === item.name)
      if (field) markErrors(form, { [field.name]: invalidMessage[field.name] })
      else setFailure('Không thể lưu suất. Vui lòng thử lại.')
    } finally {
      active.current = null
      if (!request.signal.aborted) setBusy(false)
    }
  }

  return <form className="organizer-form organizer-slot-form" method="post" onSubmit={submit} aria-busy={busy}
    aria-labelledby={id + '-title'}>
    <h3 id={id + '-title'}>{slot ? 'Sửa suất đã lưu' : 'Suất mới'}</h3>
    {fields.map(({ name, label, type, hint }) => {
      const inputId = id + '-' + name
      const message = errors[name]
      const describedBy = [hint ? inputId + '-hint' : '', message ? inputId + '-error' : ''].filter(Boolean).join(' ')
      return <div className="organizer-field" key={name}>
        <label htmlFor={inputId}>{label}</label>
        {hint && <p className="organizer-hint" id={inputId + '-hint'}>{hint}</p>}
        <input id={inputId} name={name} type={type} defaultValue={initial[name]} readOnly={busy}
          autoFocus={name === 'startsAt'} inputMode={type === 'text' ? 'numeric' : undefined}
          aria-invalid={Boolean(message)} aria-describedby={describedBy || undefined}
          onChange={() => { if (message) setErrors(previous => ({ ...previous, [name]: undefined })) }} />
        {message && <p id={inputId + '-error'} className="organizer-field-error">{message}</p>}
      </div>
    })}
    <div className="organizer-actions">
      <button className="primary" type="submit" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu suất'}</button>
      <button className="secondary" type="button" onClick={onCancel} disabled={busy}>Hủy</button>
    </div>
    {failure && <p role="alert">{failure}</p>}
  </form>
}

export function SlotsEditor({ access, path, initialSlots, readOnly, publishing, issues,
  onEditingChange, onSlotChanged }: Readonly<{
  access: Access, path: string, initialSlots: OrganizerSlot[], readOnly: boolean, publishing: boolean,
  issues: PublishIssue[], onEditingChange: (editing: boolean) => void, onSlotChanged: (id: string) => void
}>) {
  const titleId = useId()
  const [slots, setSlots] = useState(initialSlots)
  const [editing, setEditing] = useState<OrganizerSlot | 'new'>()
  const [removing, setRemoving] = useState<string>()
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const deletion = useRef<AbortController | null>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef<HTMLButtonElement | null>(null)
  const locked = readOnly || publishing || Boolean(removing || editing)

  useEffect(() => () => deletion.current?.abort(), [])
  useEffect(() => {
    if (!locked && returnFocus.current) {
      const button = returnFocus.current.isConnected ? returnFocus.current : addButton.current
      button?.focus()
      returnFocus.current = null
    }
  }, [locked])

  function startEdit(slot: OrganizerSlot | 'new', button: HTMLButtonElement) {
    returnFocus.current = button
    setNotice('')
    setError('')
    setEditing(slot)
    onEditingChange(true)
  }

  function closeEditor() {
    setEditing(undefined)
    onEditingChange(false)
  }

  function save(slot: OrganizerSlot) {
    setSlots(items => [...items.filter(item => item.id !== slot.id), slot]
      .sort((a, b) => slotTime(a) - slotTime(b) || a.id.localeCompare(b.id)))
    closeEditor()
    onSlotChanged(slot.id)
    setNotice('Đã lưu suất.')
  }

  async function remove(slot: OrganizerSlot, button: HTMLButtonElement) {
    if (locked || deletion.current) return
    const request = new AbortController()
    deletion.current = request
    returnFocus.current = button
    setError('')
    setNotice('')
    setRemoving(slot.id)
    onEditingChange(true)
    try {
      await organizerFetch(path + '/' + encodeURIComponent(slot.id), access.token, request.signal, { method: 'DELETE' })
      if (request.signal.aborted) return
      setSlots(items => items.filter(item => item.id !== slot.id))
      onSlotChanged(slot.id)
      setNotice('Đã bỏ suất.')
    } catch (failure) {
      if (request.signal.aborted) return
      if (failure instanceof OrganizerRequestError && failure.status === 401) access.onUnauthorized()
      else setError('Không thể bỏ suất. Vui lòng thử lại.')
    } finally {
      deletion.current = null
      if (!request.signal.aborted) {
        setRemoving(undefined)
        onEditingChange(false)
      }
    }
  }

  return <section className="organizer-panel" aria-labelledby={titleId}>
    <div className="organizer-section-heading">
      <h2 id={titleId}>Suất tham dự</h2>
      {!readOnly && <button className="secondary" type="button" ref={addButton}
        onClick={event => startEdit('new', event.currentTarget)} disabled={locked}>Thêm suất</button>}
    </div>
    {slots.length === 0 && <p>Chưa có suất nào.</p>}
    {issues.filter(issue => issue.field === 'slots').map(issue =>
      <p key={issue.field} className="organizer-field-error">{issue.message}</p>)}
    {slots.length > 0 && <div className="organizer-slot-list">
      {slots.map(slot => <article key={slot.id} className="organizer-slot" aria-label={titleFor(slot.startsAt)}>
        <h3>{titleFor(slot.startsAt)}</h3>
        <p>{seatSummary(slot.seatCount)}</p>
        <p>{slot.priceVnd === null ? 'Chưa nhập giá vé' : money(slot.priceVnd, 'đ')}</p>
        {issues.filter(issue => issue.slotId === slot.id).map(issue =>
          <p key={issue.field} className="organizer-field-error">{issue.message}</p>)}
        {!readOnly && <div className="organizer-actions">
          <button className="secondary" type="button" disabled={locked}
            onClick={event => startEdit(slot, event.currentTarget)}>Sửa suất</button>
          <button className="secondary" type="button" disabled={locked}
            onClick={event => void remove(slot, event.currentTarget)}>
            {removing === slot.id ? 'Đang bỏ…' : 'Bỏ suất'}
          </button>
        </div>}
      </article>)}
    </div>}
    {editing && <SlotForm key={editing === 'new' ? 'new' : editing.id} access={access} path={path}
      slot={editing === 'new' ? undefined : editing} onSaved={save} onCancel={closeEditor} />}
    {notice && <p className="organizer-feedback" role="status">{notice}</p>}
    {error && <p className="organizer-feedback" role="alert">{error}</p>}
  </section>
}
