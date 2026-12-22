import { useEffect, useState } from 'react'
import type { Access } from '../api/CatalogList'

const maxCoverBytes = 2 * 1024 * 1024
export const imageTypes = ['image/jpeg', 'image/png']
export const invalidFile = 'Chọn ảnh JPEG hoặc PNG hợp lệ.'
export const tooLarge = 'Ảnh bìa phải có dung lượng tối đa 2 MiB.'

export function coverError(file?: File) {
  if (!file || file.size === 0 || (file.type && !imageTypes.includes(file.type))) return invalidFile
  return file.size > maxCoverBytes ? tooLarge : ''
}

export function CoverPreview({ access: { token, onUnauthorized }, path }: { access: Access, path: string }) {
  const [src, setSrc] = useState<string>()
  const [failed, setFailed] = useState(false)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const request = new AbortController()
    let blobUrl: string | undefined
    setSrc(undefined)
    setFailed(false)

    async function load() {
      try {
        const response = await fetch('/api/v1' + path, {
          headers: { Authorization: 'Bearer ' + token }, signal: request.signal, cache: 'no-store',
        })
        if (request.signal.aborted) return
        if (response.status === 401) return onUnauthorized()
        if (!response.ok) throw Error('Cover unavailable')
        const image = await response.blob()
        if (!request.signal.aborted) {
          blobUrl = URL.createObjectURL(image)
          setSrc(blobUrl)
        }
      } catch {
        if (request.signal.aborted) return
        setFailed(true)
      }
    }

    void load()
    return () => {
      request.abort()
      if (blobUrl) URL.revokeObjectURL(blobUrl)
    }
  }, [path, token, onUnauthorized, reload])

  if (failed) {
    return <div>
      <p role="alert">Không thể hiển thị ảnh bìa đã lưu.</p>
      <button className="secondary" type="button" onClick={() => setReload(value => value + 1)}>Tải lại ảnh</button>
    </div>
  }
  return src ? <img className="organizer-cover" src={src} alt="Ảnh bìa đã lưu" onError={() => setFailed(true)} />
    : <p role="status">Đang tải ảnh bìa…</p>
}
