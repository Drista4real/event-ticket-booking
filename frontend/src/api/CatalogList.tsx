import { useEffect, useState, type ReactNode } from 'react'

export interface Access {
  token: string
  onUnauthorized: () => void
}

export async function readList<T>(path: string, { token, onUnauthorized }: Access, signal: AbortSignal) {
  const response = await fetch('/api/v1' + path, {
    headers: { Authorization: 'Bearer ' + token }, signal, cache: 'no-store'
  })
  if (signal.aborted) return
  if (response.status === 401) {
    onUnauthorized()
    return
  }
  if (!response.ok) throw new Error('List unavailable')
  const items: T[] = await response.json()
  if (!Array.isArray(items)) throw new Error('Invalid list')
  if (!signal.aborted) return items
}

interface ListProps<T> extends Access {
  path: string
  noun: string
  empty: string
  children: (items: T[]) => ReactNode
}

type Load<T> = { status: 'loading' | 'failed' } | { status: 'ready', items: T[] }

export function CatalogList<T>({ path, token, onUnauthorized, noun, empty, children }: ListProps<T>) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<Load<T>>({ status: 'loading' })

  useEffect(() => {
    const request = new AbortController()
    setResult({ status: 'loading' })
    async function load() {
      try {
        const items = await readList<T>(path, { token, onUnauthorized }, request.signal)
        if (items && !request.signal.aborted) setResult({ status: 'ready', items })
      } catch {
        if (!request.signal.aborted) setResult({ status: 'failed' })
      }
    }
    void load()
    return () => request.abort()
  }, [path, token, onUnauthorized, attempt])

  if (result.status === 'ready') return result.items.length ? children(result.items) : <p role="status">{empty}</p>
  if (result.status === 'loading') return <p role="status">Đang tải {noun}…</p>
  return <div><p role="alert">Không tải được {noun}.</p>
    <button className="secondary" onClick={() => setAttempt(attempt + 1)}>Thử lại</button></div>
}
