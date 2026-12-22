import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import type { Access } from '../api/CatalogList'
import { organizerFetch, OrganizerRequestError } from './organizerApi'
import { CoverPreview, coverError, imageTypes, invalidFile, tooLarge } from '../covers/CoverPreview'

export function CoverEditor({ access, path, initialVersion, locked = false, onEditingChange }: Readonly<{
  access: Access, path: string, initialVersion?: string | null, locked?: boolean,
  onEditingChange?: (editing: boolean) => void
}>) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const upload = useRef<AbortController | null>(null)
  const [version, setVersion] = useState(initialVersion)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [fieldError, setFieldError] = useState('')
  const [selected, setSelected] = useState(false)

  useEffect(() => () => upload.current?.abort(), [])

  function selectFile(hasFile: boolean) {
    setSelected(hasFile)
    onEditingChange?.(hasFile)
    setFieldError('')
    setError('')
    setNotice('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (locked || upload.current) return
    setNotice('')
    setError('')
    const file = input.current?.files?.[0]
    const issue = coverError(file)
    if (!file || issue) {
      setFieldError(issue)
      input.current?.focus()
      return
    }

    const form = event.currentTarget
    const request = new AbortController()
    upload.current = request
    setBusy(true)
    try {
      const response = await organizerFetch(path, access.token, request.signal, { method: 'PUT', body: file })
      const saved: { version: string } = await response.json()
      if (request.signal.aborted) return
      setVersion(saved.version)
      form.reset()
      selectFile(false)
      setNotice('Đã lưu ảnh bìa.')
    } catch (failure) {
      if (request.signal.aborted) return
      const status = failure instanceof OrganizerRequestError ? failure.status : undefined
      if (status === 401) access.onUnauthorized()
      else if (status === 413) setFieldError(tooLarge)
      else if (status === 415) setFieldError(invalidFile)
      else setError('Không thể tải ảnh lên. Vui lòng thử lại.')
    } finally {
      upload.current = null
      if (!request.signal.aborted) setBusy(false)
    }
  }

  return <section className="organizer-panel" aria-labelledby={id + '-title'}>
    <h2 id={id + '-title'}>Ảnh bìa</h2>
    {version
      ? <CoverPreview key={version} access={access} path={path} />
      : <p>Chưa có ảnh bìa.</p>}
    <form className="organizer-form" method="post" onSubmit={submit} aria-busy={busy}>
      <div className="organizer-field">
        <label htmlFor={id + '-file'}>Chọn ảnh bìa</label>
        <p className="organizer-hint" id={id + '-hint'}>JPEG hoặc PNG, tối đa 2 MiB.</p>
        <input id={id + '-file'} ref={input} name="cover" type="file" accept={imageTypes.join(',')}
          disabled={locked || busy} aria-invalid={Boolean(fieldError)}
          aria-describedby={fieldError ? id + '-hint ' + id + '-error' : id + '-hint'}
          onChange={event => selectFile(Boolean(event.currentTarget.files?.length))} />
        {fieldError && <p id={id + '-error'} role="alert">{fieldError}</p>}
      </div>
      <div className="organizer-actions">
        <button className="secondary" type="submit" disabled={locked || busy}>
          {busy ? 'Đang tải ảnh…' : 'Tải ảnh lên'}
        </button>
        {selected && <button className="secondary" type="button" disabled={locked || busy} onClick={() => {
          if (input.current) input.current.value = ''
          selectFile(false)
        }}>Bỏ tệp đã chọn</button>}
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </form>
  </section>
}
