import { useEffect, useRef, useState } from 'react'
import { Camera, Upload, X } from 'lucide-react'
import { AvatarCropper, centered, type Crop } from './AvatarCropper'
import type { Avatar } from './useAvatar'

function jpeg(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('JPEG encoding failed')), 'image/jpeg', 0.88)
  )
}

export function AvatarEditor({ avatar, initials }: { avatar: Avatar; initials: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [busy, setBusy] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState<Crop>()
  const image = draft?.image
  useEffect(() => () => image?.close(), [image])

  async function choose(file: File) {
    setError('')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError('Chọn ảnh JPG, PNG hoặc WebP không quá 5 MB.')
      return
    }
    setBusy(true)
    try {
      const selected = await createImageBitmap(file)
      if (dialog.current?.open) setDraft(centered(selected))
      else selected.close()
    } catch {
      setError('Không đọc được ảnh. Hãy chọn ảnh khác.')
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    if (!removing && !canvas.current) return
    setBusy(true)
    setError('')
    try {
      const photo = removing ? undefined : await jpeg(canvas.current!)
      if (await avatar.save(photo)) dialog.current?.close()
      else setError('Không lưu được ảnh đại diện. Vui lòng thử lại.')
    } catch {
      setError('Không xử lý được ảnh. Hãy chọn ảnh khác.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button className="avatar-edit" aria-label="Đổi ảnh đại diện" onClick={() => dialog.current?.showModal()}>
        {avatar.src ? <img src={avatar.src} alt="" /> : initials}
        <span><Camera size={16} /></span>
      </button>
      <dialog ref={dialog} aria-labelledby="avatar-title" className="avatar-dialog"
        onCancel={(event) => { if (busy) event.preventDefault() }}
        onClose={() => { setDraft(undefined); setRemoving(false); setError('') }}>
        <div className="account-heading">
          <h2 id="avatar-title">Ảnh đại diện</h2>
          <button aria-label="Đóng" disabled={busy} onClick={() => dialog.current?.close()}><X size={20} /></button>
        </div>
        {draft ? (
          <AvatarCropper canvas={canvas} crop={draft} change={setDraft} busy={busy} />
        ) : (
          <>
            <div className="avatar-preview">{avatar.src ? <img src={avatar.src} alt="Ảnh đại diện" /> : initials}</div>
            <p>{removing ? 'Xóa ảnh này và dùng tên viết tắt?' : 'JPG, PNG hoặc WebP · Tối đa 5 MB'}</p>
          </>
        )}
        <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp" hidden
          aria-label="Tải ảnh đại diện" onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void choose(file)
          }} />
        {error && <p role="alert">{error}</p>}
        <div className="avatar-actions">
          {removing ? (
            <button className="secondary" disabled={busy} onClick={() => dialog.current?.close()}>Hủy</button>
          ) : (
            <button className="secondary" disabled={busy} onClick={() => picker.current?.click()}>
              <Upload size={17} /> Chọn ảnh
            </button>
          )}
          {draft || removing ? (
            <button className="primary" disabled={busy} onClick={save}>{removing ? 'Xác nhận xóa' : 'Lưu ảnh'}</button>
          ) : avatar.src && (
            <button className="remove-avatar" disabled={busy} onClick={() => setRemoving(true)}>Xóa ảnh</button>
          )}
        </div>
        {busy && <p role="status">Đang xử lý ảnh…</p>}
      </dialog>
    </>
  )
}
