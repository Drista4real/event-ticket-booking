import { useEffect, useState } from 'react'
import { readResource } from '../api/CatalogList'

interface Capabilities {
  canOrganize?: boolean
  canAdmin?: boolean
}

export function useCapabilities(token?: string) {
  const [result, setResult] = useState<{ token: string; capabilities: Capabilities }>()

  useEffect(() => {
    if (!token) {
      setResult(undefined)
      return
    }
    const request = new AbortController()
    void readResource<Capabilities>('/me/capabilities', { token }, request.signal)
      .then(capabilities => {
        if (!request.signal.aborted && capabilities) setResult({ token, capabilities })
      })
      .catch(() => {
        if (!request.signal.aborted) setResult(undefined)
      })
    return () => request.abort()
  }, [token])

  return result?.token === token ? result?.capabilities : undefined
}
