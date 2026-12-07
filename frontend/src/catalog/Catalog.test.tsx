import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Catalog } from './Catalog'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })
const eventList = [{ eventId: 'one', name: 'Đêm nhạc' }, { eventId: 'two', name: 'Mùa hè' }]
const slots = [{ sessionId: 'a', startsAt: '2027-01-20T12:00:00Z' }, { sessionId: 'b', startsAt: '2027-01-20T14:00:00Z' }]
const list = (data: unknown) => Response.json(data)
function start(fetcher: typeof fetch) {
  vi.stubGlobal('fetch', fetcher)
  const unauthorized = vi.fn()
  render(<Catalog userId="customer" token="test-token" onUnauthorized={unauthorized} />)
  return unauthorized
}

it('sends the bearer token and waits for both the event and session choices', async () => {
  const fetcher = vi.fn<typeof fetch>(async (url, init) => {
    if (new Headers(init?.headers).get('Authorization') !== 'Bearer test-token') return new Response(null, {status: 401})
    return list(url === '/api/v1/events' ? eventList : slots)
  })
  start(fetcher)
  const event = await screen.findByRole('button', { name: 'Đêm nhạc' })
  expect(fetcher).toHaveBeenCalledTimes(1)
  fireEvent.click(event)
  const early = await screen.findByRole<HTMLInputElement>('radio', { name: /19:00/ })
  expect(early.checked).toBe(false)
  const late = screen.getByRole<HTMLInputElement>('radio', { name: /21:00/ })
  fireEvent.click(early)
  expect(early.checked).toBe(true)
  fireEvent.click(late)
  expect(late.checked).toBe(true)
  expect(early.checked).toBe(false)
  expect(screen.getAllByText(/20\/01\/2027/).length).toBeGreaterThan(0)
})

it('ignores the previous event response even when it resolves after the empty event', async () => {
  let resolveOld!: (data: Response) => void
  start(async url => {
    if (url === '/api/v1/events') return list(eventList)
    if (url === '/api/v1/events/one/sessions') return new Promise<Response>(resolve => { resolveOld = resolve })
    if (url === '/api/v1/events/two/sessions') return list([])
    throw new Error('Unexpected URL')
  })
  fireEvent.click(await screen.findByRole('button', { name: 'Đêm nhạc' }))
  expect(await screen.findByText(/Đang tải suất/)).toBeDefined()
  fireEvent.click(screen.getByRole('button', { name: 'Mùa hè' }))
  expect(await screen.findByText(/chưa có suất mở bán/i)).toBeDefined()
  await act(async () => { resolveOld(list(slots)) })
  expect(screen.queryByRole('radio')).toBeNull()
  expect(screen.getByText(/chưa có suất mở bán/i)).toBeDefined()
})

it('allows retrying a failed catalog and displays a distinct empty catalog', async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null, {status: 503})).mockResolvedValueOnce(list([]))
  start(fetcher)
  expect(await screen.findByRole('alert')).toBeDefined()
  fireEvent.click(screen.getByRole('button', { name: /thử lại/i }))
  expect(await screen.findByText(/chưa có sự kiện/i)).toBeDefined()
})

it('invalidates the current session when the API rejects its token', async () => {
  const unauthorized = start(async () => new Response(null, {status: 401}))
  await waitFor(() => expect(unauthorized).toHaveBeenCalledTimes(1))
})
