import { useEffect, useId, useRef, useState } from 'react'
import { Check, ImagePlus, ImageOff, Trash2 } from 'lucide-react'
import type { Access } from '../api/CatalogList'
import { CoverPreview, coverError, imageTypes, invalidFile, tooLarge } from '../covers/CoverPreview'
import type { EventCover } from './adminEvent'

type Props = {
  access: Access
  path: string
  name: string
  cover: EventCover
  onSaved: (cover: EventCover) => void
  reload: () => void
}

export function AdminCover({ access, path, name, cover, onSaved, reload }: Props) {
  const id = useId()
  const picker = useRef<HTMLInputElement>(null)
  const choose = useRef<HTMLButtonElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const request = useRef<AbortController | null>(null)
  const [pending, setPending] = useState<{ file: File; url: string }>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [broken, setBroken] = useState(false)
  const hasCover = Boolean(cover.version || cover.imageUrl)

  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => () => { if (pending) URL.revokeObjectURL(pending.url) }, [pending])
  useEffect(() => { if (!busy && (notice || error)) choose.current?.focus() }, [busy, notice, error])

  function select(file?: File) {
    if (!file) return
    setNotice('')
    const issue = coverError(file)
    setError(issue)
    setPending(issue ? undefined : { file, url: URL.createObjectURL(file) })
  }

  async function save(method: 'PUT' | 'DELETE') {
    if (request.current || (method === 'PUT' && !pending)) return
    if (dialog.current?.open) dialog.current.close()
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/v1' + path, {
        method, signal: controller.signal,
        headers: { Authorization: 'Bearer ' + access.token, 'If-Match': '"' + (cover.version ?? 'none') + '"' },
        body: method === 'PUT' ? pending?.file : undefined,
      })
      if (controller.signal.aborted) return
      if (response.status === 401) return access.onUnauthorized()
      if (response.status === 403 || response.status === 404) return reload()
      if (response.status === 412) {
        setPending(undefined)
        setError('Ảnh đã thay đổi. Hãy làm mới trang sự kiện trước khi tiếp tục.')
        return
      }
      if (response.status === 413) return setError(tooLarge)
      if (response.status === 415) return setError(invalidFile)
      if (!response.ok) throw Error('Cover update failed')
      const saved: EventCover = method === 'PUT' ? await response.json() : { version: null, imageUrl: null }
      if (controller.signal.aborted) return
      onSaved(saved)
      setPending(undefined)
      setNotice(method === 'PUT' ? 'Đã lưu ảnh bìa.' : 'Đã gỡ ảnh bìa.')
    } catch {
      if (!controller.signal.aborted) setError('Chưa xác nhận được kết quả. Hãy làm mới để kiểm tra ảnh đã lưu.')
    } finally {
      request.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  return <section className="admin-cover" aria-labelledby={id} aria-busy={busy}>
    <div className="cover-frame">
      {pending ? <img src={pending.url} alt="Xem trước ảnh mới" onError={() => {
        setPending(undefined)
        setError(invalidFile)
      }} /> : cover.version ? <CoverPreview key={cover.version} access={access} path={path + '?v=' + cover.version} />
        : cover.imageUrl && !broken ? <img src={cover.imageUrl} alt="Ảnh bìa đã lưu"
          referrerPolicy="no-referrer" onError={() => setBroken(true)} />
          : <ImageOff aria-hidden="true" size={34} />}
    </div>
    <div>
      <h2 id={id}>Ảnh bìa</h2>
      <p className="admin-muted" aria-live="polite">{pending ? 'Xem trước · ' + pending.file.name :
        (hasCover ? (broken && !cover.version ? 'Ảnh không tải được. ' : '') : 'Chưa có ảnh. ') + 'JPEG hoặc PNG, tối đa 2\u00a0MiB.'}</p>
      <input hidden type="file" ref={picker} accept={imageTypes.join(',')} aria-label="Chọn ảnh bìa"
        onChange={e => { select(e.target.files?.[0]); e.target.value = '' }} />
      <div className="cover-buttons">
        {pending && <button className="primary" disabled={busy} onClick={() => void save('PUT')}>
          <Check size={18} />{busy ? 'Đang lưu…' : 'Lưu ảnh'}</button>}
        <button className="secondary" ref={choose} disabled={busy} onClick={() => picker.current?.click()}>
          <ImagePlus size={18} />{pending ? 'Chọn lại' : hasCover ? 'Thay ảnh' : 'Thêm ảnh'}</button>
        {pending ? <button disabled={busy} onClick={() => {
          setPending(undefined)
          setError('')
          choose.current?.focus()
        }}>Hủy</button> : hasCover && <button className="remove-cover" disabled={busy} onClick={() => {
          dialog.current?.showModal()
          cancel.current?.focus()
        }}><Trash2 size={17} />{busy ? 'Đang gỡ…' : 'Gỡ ảnh'}</button>}
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
    <dialog ref={dialog} className="admin-sales-dialog" aria-labelledby={id + '-confirm'}>
      <h2 id={id + '-confirm'}>Gỡ ảnh bìa?</h2>
      <p>Ảnh hiện tại của <strong>{name}</strong> sẽ được gỡ. Trang sự kiện sẽ dùng hình mặc định.</p>
      <div className="admin-sales-actions">
        <button ref={cancel} className="secondary" onClick={() => dialog.current?.close()}>Giữ ảnh</button>
        <button className="primary" onClick={() => void save('DELETE')}>Xác nhận gỡ</button>
      </div>
    </dialog>
  </section>
}
