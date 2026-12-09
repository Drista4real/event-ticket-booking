import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import type { Access } from '../api/CatalogList'
import { organizerRequest, OrganizerRequestError, type OrganizerEvent } from './organizerApi'

export function EventForm({ access, path, event, onSaved }: {
  access: Access, path: string, event?: OrganizerEvent, onSaved: (event: OrganizerEvent) => void
}) {
  const id = useId()
  const nameInput = useRef<HTMLInputElement>(null)
  const activeRequest = useRef<AbortController | null>(null)
  const [pending, setPending] = useState(false)
  const [nameError, setNameError] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const published = event?.state === 'PUBLISHED'
  const saveLabel = published ? 'Lưu thay đổi' : 'Lưu bản nháp'
  const submitLabel = event ? saveLabel : 'Tạo bản nháp'

  useEffect(() => () => activeRequest.current?.abort(), [])

  async function submit(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault()
    if (activeRequest.current) return
    const form = submission.currentTarget
    const fields = new FormData(form)
    const name = String(fields.get('name') ?? '').trim()
    setError('')
    setNotice('')
    if (!published && !name) {
      setNameError(true)
      nameInput.current?.focus()
      return
    }
    const data: { name?: string, description?: string | null, location?: string | null } = {}
    if (!published) data.name = name
    if (event) {
      data.description = String(fields.get('description') ?? '').trim() || null
      if (!published) data.location = String(fields.get('location') ?? '').trim() || null
    }
    const request = new AbortController()
    activeRequest.current = request
    setPending(true)
    try {
      const saved = await organizerRequest<OrganizerEvent>(path, access.token, request.signal, {
        method: event ? 'PATCH' : 'POST', data
      })
      if (request.signal.aborted) return
      onSaved(saved)
      if (!event) {
        form.reset()
        setNotice('Đã tạo bản nháp.')
      } else {
        setNotice(published ? 'Đã lưu thay đổi.' : 'Đã lưu bản nháp.')
      }
    } catch (failure) {
      if (request.signal.aborted) return
      if (failure instanceof OrganizerRequestError && failure.status === 401) access.onUnauthorized()
      else setError('Không thể lưu sự kiện. Vui lòng thử lại.')
    } finally {
      activeRequest.current = null
      if (!request.signal.aborted) setPending(false)
    }
  }

  return <form className="organizer-form" method="post" onSubmit={submit} aria-busy={pending}>
    <div className="organizer-field">
      <label htmlFor={id + '-name'}>Tên sự kiện{!published && <span aria-hidden="true"> *</span>}</label>
      <input ref={nameInput} id={id + '-name'} name="name" type="text" defaultValue={event?.name}
        required={!published} readOnly={published || pending}
        aria-invalid={nameError || undefined} aria-describedby={nameError ? id + '-name-error' : undefined}
        onChange={() => { if (nameError) setNameError(false) }} />
      {nameError && <p id={id + '-name-error'} role="alert">Nhập tên sự kiện.</p>}
    </div>
    {event && <>
      <div className="organizer-field">
        <label htmlFor={id + '-description'}>Mô tả</label>
        <textarea id={id + '-description'} name="description" rows={5} defaultValue={event.description ?? ''}
          required={published} readOnly={pending} />
      </div>
      <div className="organizer-field">
        <label htmlFor={id + '-location'}>Địa điểm</label>
        <input id={id + '-location'} name="location" type="text" defaultValue={event.location ?? ''}
          readOnly={published || pending} />
      </div>
    </>}
    <button className="primary" type="submit" disabled={pending}>
      {pending ? 'Đang lưu…' : submitLabel}
    </button>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
  </form>
}
