import { useEffect, useRef, useState } from 'react'
import type { Access } from '../api/CatalogList'

const path = '/api/v1/me/avatar'

export function useImageUrl(blob?: Blob) {
  const [image, setImage] = useState<{ blob: Blob; url: string }>()
  useEffect(() => {
    if (!blob) {
      setImage(undefined)
      return
    }
    const url = URL.createObjectURL(blob)
    setImage({ blob, url })
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return image?.blob === blob ? image?.url : undefined
}

export function useAvatar(access?: Access) {
  const token = access?.token
  const [photo, setPhoto] = useState<{ token: string; blob: Blob }>()
  const request = useRef<AbortController | null>(null)
  useEffect(() => {
    setPhoto(undefined)
    if (!token) return
    const controller = new AbortController()
    request.current = controller
    async function load(token: string) {
      const response = await fetch(path, {
        headers: { Authorization: 'Bearer ' + token }, signal: controller.signal, cache: 'no-store',
      })
      if (response.ok && response.headers.get('Content-Type') === 'image/jpeg') {
        const blob = await response.blob()
        if (!controller.signal.aborted) setPhoto({ token, blob })
      }
    }
    void load(token).catch(() => { /* Initials remain available offline. */ })
    return () => request.current?.abort()
  }, [token])
  const src = useImageUrl(photo && photo.token === token ? photo.blob : undefined)

  async function save(blob?: Blob) {
    if (!access || !token) return false
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    try {
      const response = await fetch(path, {
        method: blob ? 'PUT' : 'DELETE',
        headers: { Authorization: 'Bearer ' + token },
        body: blob,
        signal: controller.signal,
      })
      if (controller.signal.aborted) return false
      if (response.status === 401) access.onUnauthorized()
      if (!response.ok) return false
      setPhoto(blob ? { token, blob } : undefined)
      return true
    } catch {
      return false
    }
  }
  return { src, save }
}

export type Avatar = ReturnType<typeof useAvatar>
