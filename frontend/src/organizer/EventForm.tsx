import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import type { Access } from '../api/CatalogList'
import { categoryLabels, featuredCities } from '../catalog/eventMetadata'
import { organizerRequest, OrganizerRequestError, type OrganizerEvent } from './organizerApi'
import type { PublishIssue } from './PublishEvent'

export function EventForm({ access, path, event, onSaved, locked = false, onEditingChange, issues = [] }: Readonly<{
  access: Access, path: string, event?: OrganizerEvent, onSaved: (event: OrganizerEvent) => void,
  locked?: boolean, onEditingChange?: (editing: boolean) => void, issues?: PublishIssue[]
}>) {
  const id = useId()
  const nameInput = useRef<HTMLInputElement>(null)
  const activeRequest = useRef<AbortController | null>(null)
  const [pending, setPending] = useState(false)
  const [nameError, setNameError] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const published = event?.state === 'PUBLISHED'
  const inactive = locked || pending
  const nameIssue = issues.find(issue => issue.field === 'name')?.message
  const descriptionIssue = issues.find(issue => issue.field === 'description')?.message
  const locationIssue = issues.find(issue => issue.field === 'location')?.message
  const saveLabel = published ? 'Lưu thay đổi' : 'Lưu bản nháp'
  const submitLabel = event ? saveLabel : 'Tạo bản nháp'

  useEffect(() => () => activeRequest.current?.abort(), [])

  async function submit(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault()
    if (locked || activeRequest.current) return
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
    const data: Record<string, string | null> = {}
    if (!published) data.name = name
    if (event) {
      data.description = String(fields.get('description') ?? '').trim() || null
      if (!published) {
        data.location = String(fields.get('location') ?? '').trim() || null
        for (const key of ['category', 'city', 'address'] as const) {
          const value = String(fields.get(key) ?? '').trim() || null
          if (value !== (event[key] ?? null)) data[key] = value
        }
      }
    }
    const request = new AbortController()
    activeRequest.current = request
    setPending(true)
    onEditingChange?.(true)
    try {
      const saved = await organizerRequest<OrganizerEvent>(path, access.token, request.signal, {
        method: event ? 'PATCH' : 'POST', data
      })
      if (request.signal.aborted) return
      onSaved(saved)
      onEditingChange?.(false)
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

  return <form className="organizer-form" method="post" onSubmit={submit} aria-busy={pending}
    onChange={() => onEditingChange?.(true)}>
    <div className="organizer-field">
      <label htmlFor={id + '-name'}>Tên sự kiện{!published && <span aria-hidden="true"> *</span>}</label>
      <input ref={nameInput} id={id + '-name'} name="name" type="text" defaultValue={event?.name}
        required={!published} readOnly={published || inactive}
        aria-invalid={nameError || Boolean(nameIssue) || undefined}
        aria-describedby={nameError || nameIssue ? id + '-name-error' : undefined}
        onChange={() => { if (nameError) setNameError(false) }} />
      {(nameError || nameIssue) && <p id={id + '-name-error'} role="alert">{nameIssue ?? 'Nhập tên sự kiện.'}</p>}
    </div>
    {event && <>
      <div className="organizer-attributes">
        <div className="organizer-field">
          <label htmlFor={id + '-category'}>Danh mục</label>
          <select id={id + '-category'} name="category" defaultValue={event.category ?? ''}
            disabled={published || inactive}>
            <option value="">Chưa chọn</option>
            {Object.entries(categoryLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
        <div className="organizer-field">
          <label htmlFor={id + '-city'}>Tỉnh, thành phố</label>
          <input id={id + '-city'} name="city" list={id + '-cities'} maxLength={80}
            defaultValue={event.city ?? ''} readOnly={published || inactive} />
          <datalist id={id + '-cities'}>
            {featuredCities.map(city => <option key={city} value={city} />)}
          </datalist>
        </div>
      </div>
      <div className="organizer-field">
        <label htmlFor={id + '-location'}>Địa điểm</label>
        <input id={id + '-location'} name="location" type="text" defaultValue={event.location ?? ''}
          readOnly={published || inactive} aria-invalid={Boolean(locationIssue)}
          aria-describedby={locationIssue ? id + '-location-error' : undefined} />
        {locationIssue && <p id={id + '-location-error'} className="organizer-field-error">{locationIssue}</p>}
      </div>
      <div className="organizer-field">
        <label htmlFor={id + '-address'}>Địa chỉ</label>
        <input id={id + '-address'} name="address" maxLength={240} defaultValue={event.address ?? ''}
          readOnly={published || inactive} placeholder="Số nhà, đường, phường hoặc xã" />
      </div>
      <div className="organizer-field">
        <label htmlFor={id + '-description'}>Mô tả</label>
        <textarea id={id + '-description'} name="description" rows={4} defaultValue={event.description ?? ''}
          required={published} readOnly={inactive}
          aria-invalid={Boolean(descriptionIssue)}
          aria-describedby={descriptionIssue ? id + '-description-error' : undefined} />
        {descriptionIssue && <p id={id + '-description-error'} className="organizer-field-error">{descriptionIssue}</p>}
      </div>
    </>}
    <button className="primary" type="submit" disabled={inactive}>
      {pending ? 'Đang lưu…' : submitLabel}
    </button>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
  </form>
}
