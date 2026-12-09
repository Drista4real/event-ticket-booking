import { useEffect, useState, type ReactNode } from 'react'

export interface Access {
  token: string
  onUnauthorized: () => void
}

type ReadAccess = Partial<Access>
type Read<T> = (path: string, access: ReadAccess, signal: AbortSignal) => Promise<T | undefined>

export class ResourceRequestError extends Error {
  constructor(readonly status: number) {
    super('Resource unavailable')
  }
}

export async function readResource<T>(path: string, { token, onUnauthorized }: ReadAccess, signal: AbortSignal) {
  const headers = token ? { Authorization: 'Bearer ' + token } : undefined
  const response = await fetch('/api/v1' + path, { headers, signal, cache: 'no-store' })
  if (signal.aborted) return
  if (response.status === 401 && token && onUnauthorized) {
    onUnauthorized()
    return
  }
  if (!response.ok) throw new ResourceRequestError(response.status)
  const data: T = await response.json()
  if (!signal.aborted) return data
}

export async function readList<T>(path: string, access: ReadAccess, signal: AbortSignal) {
  const items = await readResource<T[]>(path, access, signal)
  if (items === undefined) return
  if (!Array.isArray(items)) throw new Error('Invalid list')
  return items
}

interface ResourceProps<T> extends ReadAccess {
  path: string
  noun: string
  read?: Read<T>
  renderError?: (error: unknown) => ReactNode
  children: (data: T) => ReactNode
}

type Load<T> = { status: 'loading' } | { status: 'failed'; error: unknown } | { status: 'ready'; data: T }

export function CatalogResource<T>({ path, token, onUnauthorized, noun, read = readResource<T>, renderError,
  children }: ResourceProps<T>) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<Load<T>>({ status: 'loading' })

  useEffect(() => {
    const request = new AbortController()
    setResult({ status: 'loading' })
    async function load() {
      try {
        const data = await read(path, { token, onUnauthorized }, request.signal)
        if (data !== undefined && !request.signal.aborted) setResult({ status: 'ready', data })
      } catch (error) {
        if (!request.signal.aborted) setResult({ status: 'failed', error })
      }
    }
    void load()
    return () => request.abort()
  }, [path, token, onUnauthorized, attempt, read])

  if (result.status === 'ready') return children(result.data)
  if (result.status === 'loading') return <p role="status">Đang tải {noun}…</p>
  const specificError = renderError?.(result.error)
  if (specificError != null) return specificError
  return <div><p role="alert">Không tải được {noun}.</p>
    <button className="secondary" onClick={() => setAttempt(attempt + 1)}>Thử lại</button></div>
}

export function CatalogList<T>({ empty, children, ...props }: Omit<ResourceProps<T[]>, 'read'> & { empty: string }) {
  return <CatalogResource<T[]> {...props} read={readList<T>}>
    {items => items.length ? children(items) : <p role="status">{empty}</p>}
  </CatalogResource>
}
