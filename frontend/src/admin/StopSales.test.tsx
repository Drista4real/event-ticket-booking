import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import AdminArea from './AdminArea'

const eventId = '6ac57c04-1717-4570-9451-fa21838ee0dd'
const path = '/api/v1/admin/events/' + eventId
const name = 'Workshop in tranh nổi'
const decision = { eventId, adminSubject: '61ef4574-524b-4ab4-8292-bc7bcbb2bbe3',
  stoppedAt: '2027-01-20T11:41:00Z', reason: 'Workshop trùng' }
const event = { eventId, name, organizer: { subject: 'mai', displayName: 'Mai' }, saleStatus: 'OPEN',
  asOf: '2027-01-20T11:40:00Z', stop: null, revision: 0, history: [], sessions: [
    { sessionId: 'early', startsAt: '2027-01-20T12:00:00Z', available: 20, held: 0, sold: 0,
      saleStatus: 'OPEN', eligibleIfReopened: true },
    { sessionId: 'late', startsAt: '2027-01-20T14:00:00Z', available: 12, held: 0, sold: 0,
      saleStatus: 'OPEN', eligibleIfReopened: true },
  ] }
const stopped = { ...event, saleStatus: 'STOPPED', stop: decision, revision: 1,
  history: [{ eventId, revision: 1, kind: 'STOP', adminSubject: decision.adminSubject,
    decidedAt: decision.stoppedAt, reason: decision.reason }],
  sessions: event.sessions.map(session => ({ ...session, saleStatus: 'CLOSED' })) }

const dialogPrototype = HTMLDialogElement.prototype
const originalShow = Object.getOwnPropertyDescriptor(dialogPrototype, 'showModal')
const originalClose = Object.getOwnPropertyDescriptor(dialogPrototype, 'close')
beforeEach(() => {
  // jsdom has no native top layer. Playwright covers real dialog focus and Escape.
  if (!originalShow) Object.defineProperty(dialogPrototype, 'showModal', { configurable: true,
    value(this: HTMLDialogElement) { this.open = true } })
  if (!originalClose) Object.defineProperty(dialogPrototype, 'close', { configurable: true,
    value(this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')) } })
})
afterEach(() => {
  cleanup()
  if (!originalShow) Reflect.deleteProperty(dialogPrototype, 'showModal')
  if (!originalClose) Reflect.deleteProperty(dialogPrototype, 'close')
  vi.unstubAllGlobals()
})

function start(handle: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const fetcher = vi.fn(async (url: string, init: RequestInit) => {
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer admin')
    return handle(url, init)
  })
  vi.stubGlobal('fetch', fetcher)
  const access = { token: 'admin', onUnauthorized: vi.fn() }
  const view = render(<AdminArea access={access} eventId={eventId} />)
  return { fetcher, view, access }
}

async function open() {
  fireEvent.click(await screen.findByRole('button', { name: 'Ngừng bán' }))
  return within(await screen.findByRole('dialog', { name: 'Xác nhận ngừng bán' }))
}

function confirm(dialog: ReturnType<typeof within>, reason: string) {
  fireEvent.change(dialog.getByLabelText('Lý do ngừng bán'), { target: { value: reason } })
  fireEvent.click(dialog.getByRole('button', { name: 'Xác nhận ngừng bán' }))
}

it('shows the exact event code and session count, and sends nothing on blank input or cancellation', async () => {
  const { fetcher } = start(() => Response.json(event))
  const dialog = await open()
  expect(dialog.getByText(name)).toBeDefined()
  expect(dialog.getByText(eventId)).toBeDefined()
  expect(dialog.getByText(/2 suất/)).toBeDefined()
  confirm(dialog, '')
  expect(dialog.getByText('Nhập lý do ngừng bán.')).toBeDefined()
  confirm(dialog, ' \t ')
  expect(dialog.getByText('Nhập lý do ngừng bán.')).toBeDefined()
  fireEvent.click(dialog.getByRole('button', { name: 'Quay lại' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(fetcher.mock.calls.every(([, init]) => init.method !== 'POST')).toBe(true)
  expect(screen.getByRole('button', { name: 'Ngừng bán' })).toBeDefined()
})

it.each([
  [201, 'Đã ngừng bán sự kiện.'],
  [200, 'Sự kiện đã được ngừng bán trước đó.'],
])('renders the committed decision when the endpoint returns %i', async (httpStatus, notice) => {
  let complete!: () => void
  let applied = false
  const { fetcher } = start((url, init) => {
    if (url === path) return Response.json(applied ? stopped : event)
    expect(url).toBe(path + '/stop-sales')
    expect(JSON.parse(String(init.body))).toEqual({ reason: 'Lý do vừa nhập', expectedRevision: 0 })
    return new Promise(resolve => {
      complete = () => {
        applied = true
        resolve(Response.json(decision, { status: httpStatus }))
      }
    })
  })
  const dialog = await open()
  confirm(dialog, ' Lý do vừa nhập ')
  fireEvent.click(dialog.getByRole('button', { name: 'Xác nhận ngừng bán' }))
  expect(fetcher.mock.calls.filter(([, init]) => init.method === 'POST')).toHaveLength(1)
  await act(async () => complete())
  await screen.findByText(notice)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Ngừng bán' })).toBeNull()
  expect(screen.getByRole('heading', { name: 'Lịch sử bán vé' })).toBeDefined()
  expect(screen.getByText(decision.reason)).toBeDefined()
  expect(screen.getByText(decision.adminSubject)).toBeDefined()
  expect(screen.getAllByText('Đã đóng bán')).toHaveLength(2)
})

it('reads the same event after losing the response and shows the existing decision without resending', async () => {
  let posted = false
  const { fetcher } = start((url, init) => {
    if (init.method === 'POST') {
      expect(url).toBe(path + '/stop-sales')
      posted = true
      throw Error('response lost')
    }
    expect(url).toBe(path)
    return Response.json(posted ? stopped : event)
  })
  confirm(await open(), 'Một lý do')
  await screen.findByText('Đã ngừng bán sự kiện.')
  expect(screen.getByText(decision.reason)).toBeDefined()
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([path, path + '/stop-sales', path])
})

it('checks an unknown decision before allowing another submission', async () => {
  let reads = 0
  let posts = 0
  const { fetcher } = start((url, init) => {
    if (init.method === 'POST') {
      posts++
      if (posts === 1) throw Error('network')
      return Response.json(decision, { status: 201 })
    }
    expect(url).toBe(path)
    if (++reads === 2) throw Error('still offline')
    return Response.json(posts === 2 ? stopped : event)
  })
  const dialog = await open()
  confirm(dialog, 'Thử ngừng bán')
  expect(await dialog.findByText('Chưa kiểm tra được kết quả. Vui lòng kiểm tra lại trước khi gửi.')).toBeDefined()
  expect(dialog.getByRole<HTMLButtonElement>('button', {name: 'Xác nhận ngừng bán'}).disabled).toBe(true)
  fireEvent.click(dialog.getByRole('button', { name: 'Kiểm tra kết quả' }))
  await dialog.findByText('Chưa thấy quyết định ngừng bán. Bạn có thể xác nhận lại.')
  expect(fetcher.mock.calls.filter(([, init]) => init.method === 'POST')).toHaveLength(1)
  confirm(dialog, 'Thử ngừng bán')
  await screen.findByText('Đã ngừng bán sự kiện.')
  expect(posts).toBe(2)
})
