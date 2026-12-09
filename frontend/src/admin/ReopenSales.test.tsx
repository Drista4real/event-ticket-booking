import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import AdminArea from './AdminArea'

const eventId = '6ac57c04-1717-4570-9451-fa21838ee0dd'
const path = '/api/v1/admin/events/' + eventId
const reopenPath = path + '/reopen-sales'
const reason = 'Địa điểm đã sẵn sàng'
const stoppedAt = '2027-01-20T11:20:00Z'
const asOf = '2027-01-20T11:30:00Z'
const stop = { eventId, adminSubject: '61ef4574-524b-4ab4-8292-bc7bcbb2bbe3',
  stoppedAt, reason: 'Chờ xác nhận địa điểm' }
const firstStop = { eventId, revision: 1, kind: 'STOP', adminSubject: stop.adminSubject,
  decidedAt: stoppedAt, reason: stop.reason }
const decision = { eventId, revision: 2, kind: 'REOPEN', adminSubject: 'second-admin', decidedAt: asOf, reason }
const secondStop = { ...stop, stoppedAt: '2027-01-20T11:31:00Z', reason: 'Kiểm tra thiết bị' }
const thirdDecision = { ...firstStop, revision: 3, decidedAt: secondStop.stoppedAt, reason: secondStop.reason }
const fourthDecision = { ...decision, revision: 4, decidedAt: '2027-01-20T11:32:00Z', reason: 'Thiết bị đã sẵn sàng' }
const sessions = [
  { sessionId: 'past', startsAt: '2027-01-20T10:00:00Z', eligibleIfReopened: false },
  { sessionId: 'early', startsAt: '2027-01-20T12:00:00Z', eligibleIfReopened: true },
  { sessionId: 'late', startsAt: '2027-01-20T14:00:00Z', eligibleIfReopened: false },
].map(session => ({ ...session, saleStatus: 'CLOSED', available: 0, held: 1, sold: 2 }))
const stopped = { eventId, name: 'Workshop làm gốm', organizer: { subject: 'mai', displayName: 'Mai' },
  saleStatus: 'STOPPED', asOf, revision: 1, stop, sessions, history: [firstStop] }
const reopened = { ...stopped, saleStatus: 'OPEN', revision: 2, stop: null, history: [firstStop, decision],
  sessions: sessions.map(session => session.eligibleIfReopened ? { ...session, saleStatus: 'OPEN', available: 5 } : session) }
const stoppedAgain = { ...stopped, asOf: thirdDecision.decidedAt, revision: 3, stop: secondStop,
  history: [...reopened.history, thirdDecision] }
const noEligible = { ...stopped, asOf: sessions[1].startsAt,
  sessions: sessions.map(session => ({ ...session, eligibleIfReopened: false })) }

const dialogPrototype = HTMLDialogElement.prototype
const originalShow = Object.getOwnPropertyDescriptor(dialogPrototype, 'showModal')
const originalClose = Object.getOwnPropertyDescriptor(dialogPrototype, 'close')
beforeEach(() => {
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
  const fetcher = vi.fn(async (url: string, init: RequestInit) => handle(url, init))
  vi.stubGlobal('fetch', fetcher)
  const access = { token: 'admin', onUnauthorized: vi.fn() }
  const view = render(<AdminArea access={access} eventId={eventId} />)
  return { fetcher, view, access }
}

async function open() {
  fireEvent.click(await screen.findByRole('button', { name: 'Mở bán lại' }))
  return within(await screen.findByRole('dialog', { name: 'Xác nhận mở bán lại' }))
}

function formField(dialog: Awaited<ReturnType<typeof open>>) {
  return dialog.getByLabelText<HTMLTextAreaElement>('Lý do mở bán lại')
}

function confirm(dialog: Awaited<ReturnType<typeof open>>, input: string) {
  fireEvent.change(formField(dialog), { target: { value: input } })
  fireEvent.click(dialog.getByRole('button', { name: 'Xác nhận mở bán lại' }))
}

it('shows the exact workshop and eligibility for each session and never submits a blank or canceled action', async () => {
  const { fetcher } = start(() => Response.json(stopped))
  const dialog = await open()
  expect(dialog.getByText(stopped.name)).toBeDefined()
  expect(dialog.getByText(eventId)).toBeDefined()
  expect(dialog.getByText('Mai')).toBeDefined()
  expect(dialog.getByText(/19:00/)).toBeDefined()
  expect(dialog.getByText('Có thể nhận khách')).toBeDefined()
  expect(dialog.getByText(/17:00/)).toBeDefined()
  expect(dialog.getByText('Đã đến giờ bắt đầu')).toBeDefined()
  expect(dialog.getByText(/21:00/)).toBeDefined()
  expect(dialog.getByText('Suất đã đóng bán')).toBeDefined()

  expect(formField(dialog).getAttribute('aria-invalid')).toBe('false')
  confirm(dialog, ' \t ')
  await waitFor(() => expect(document.activeElement).toBe(formField(dialog)))
  expect(formField(dialog).getAttribute('aria-invalid')).toBe('true')
  expect(dialog.getByText('Nhập lý do mở bán lại.').id).toBe(formField(dialog).getAttribute('aria-describedby'))
  fireEvent.click(dialog.getByRole('button', { name: 'Quay lại' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(fetcher.mock.calls.filter(([, init]) => init.method === 'POST')).toHaveLength(0)
  expect(formField(await open()).value).toBe('')
})

it('explains when the stopped event has no eligible session', async () => {
  start(() => Response.json(noEligible))
  await screen.findByText('Không còn suất có thể mở bán.')
  expect(screen.queryByRole('button', { name: 'Mở bán lại' })).toBeNull()
})

it.each([
  [201, 'Đã mở bán lại sự kiện.'],
  [200, 'Sự kiện đã mở bán.'],
])('sends the displayed revision and refreshes the real session states after HTTP %i', async (code, notice) => {
  let applied = false
  const { fetcher } = start((url, init) => {
    if (url === reopenPath) {
      expect(init.method).toBe('POST')
      expect(new Headers(init.headers).get('Authorization')).toBe('Bearer admin')
      expect(JSON.parse(String(init.body))).toEqual({ reason, expectedRevision: 1 })
      applied = true
      return Response.json(decision, { status: code })
    }
    expect(url).toBe(path)
    return Response.json(applied ? reopened : stopped)
  })
  confirm(await open(), ' ' + reason + ' ')
  await screen.findByText(notice)
  expect(screen.queryByRole('dialog')).toBeNull()
  const table = within(screen.getByRole('table'))
  expect(within(table.getByRole('row', { name: /19:00/ })).getByText('Đang mở bán')).toBeDefined()
  expect(within(table.getByRole('row', { name: /19:00/ })).getByText('5')).toBeDefined()
  expect(table.getAllByText('Đã đóng bán')).toHaveLength(2)
  const history = within(screen.getByRole('list', { name: 'Lịch sử bán vé' })).getAllByRole('listitem')
  expect(history).toHaveLength(2)
  expect(within(history[1]).getByText('second-admin')).toBeDefined()
  expect(within(history[1]).getByText(reason)).toBeDefined()
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([path, reopenPath, path])
})

it('refreshes the session preview when the last eligible session starts before confirmation', async () => {
  let attempted = false
  const { fetcher } = start((url, init) => {
    if (init.method === 'POST') {
      attempted = true
      return Response.json({ code: 'NO_ELIGIBLE_SESSION' }, { status: 409 })
    }
    expect(url).toBe(path)
    return Response.json(attempted ? noEligible : stopped)
  })
  confirm(await open(), reason)
  await screen.findByText('Phiên xác nhận đã hết hiệu lực vì không còn suất có thể mở bán.')
  expect(screen.getByText('Không còn suất có thể mở bán.')).toBeDefined()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([path, reopenPath, path])
})

it('requires a fresh confirmation and the current revision after a stale response', async () => {
  const submitted: { expectedRevision: number; reason: string }[] = []
  const { fetcher } = start((url, init) => {
    if (init.method === 'POST') {
      submitted.push(JSON.parse(String(init.body)))
      return submitted.length === 1
        ? Response.json({ code: 'SALES_STATE_CHANGED' }, { status: 409 })
        : Response.json(fourthDecision, { status: 201 })
    }
    expect(url).toBe(path)
    switch (submitted.length) {
      case 1: return Response.json(stoppedAgain)
      case 2: return Response.json({ ...reopened, revision: 4, asOf: fourthDecision.decidedAt,
        history: [...stoppedAgain.history, fourthDecision] })
      default: return Response.json(stopped)
    }
  })
  confirm(await open(), 'Xác nhận cũ')
  await screen.findByText('Trạng thái bán đã thay đổi. Hãy xem lại trước khi xác nhận.')
  const rows = () => within(screen.getByRole('list', { name: 'Lịch sử bán vé' })).getAllByRole('listitem')
  expect(rows()).toHaveLength(3)
  expect(within(rows()[2]).getByText(secondStop.reason)).toBeDefined()
  expect(screen.queryByText('Xác nhận cũ')).toBeNull()
  const fresh = await open()
  expect(formField(fresh).value).toBe('')
  confirm(fresh, fourthDecision.reason)
  await screen.findByText('Đã mở bán lại sự kiện.')
  expect(rows()).toHaveLength(4)
  expect(within(rows()[3]).getByText(fourthDecision.reason)).toBeDefined()
  expect(submitted).toEqual([{ reason: 'Xác nhận cũ', expectedRevision: 1 },
    { reason: fourthDecision.reason, expectedRevision: 3 }])
  expect(fetcher.mock.calls.filter(([url]) => url === reopenPath)).toHaveLength(2)
})

it('reads the same event before retrying a lost response and retains the original revision', async () => {
  let reads = 0
  const submitted: { expectedRevision: number; reason: string }[] = []
  const { fetcher } = start((url, init) => {
    if (init.method === 'POST') {
      submitted.push(JSON.parse(String(init.body)))
      if (submitted.length === 1) throw Error('response lost')
      return Response.json(decision, { status: 200 })
    }
    expect(url).toBe(path)
    if (++reads === 2) throw Error('still offline')
    return Response.json(submitted.length === 2 ? reopened : stopped)
  })
  const dialog = await open()
  confirm(dialog, reason)
  await dialog.findByText('Chưa kiểm tra được kết quả. Vui lòng kiểm tra lại trước khi gửi.')
  expect(dialog.getByRole<HTMLButtonElement>('button', { name: 'Xác nhận mở bán lại' }).disabled).toBe(true)
  fireEvent.click(dialog.getByRole('button', { name: 'Kiểm tra kết quả' }))
  await dialog.findByText('Chưa thấy quyết định mở bán lại. Bạn có thể xác nhận lại.')
  expect(formField(dialog).value).toBe(reason)
  expect(submitted).toHaveLength(1)
  fireEvent.click(dialog.getByRole('button', { name: 'Xác nhận mở bán lại' }))
  await screen.findByText('Sự kiện đã mở bán.')
  expect(submitted).toEqual([{ reason, expectedRevision: 1 }, { reason, expectedRevision: 1 }])
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([path, reopenPath, path, path, reopenPath, path])
})

it('discards a pending response and clears the form when the session changes', async () => {
  let complete!: () => void
  let oldSignal: AbortSignal | null | undefined
  const { view, access } = start((url, init) => {
    if (init.method === 'POST') {
      oldSignal = init.signal
      return new Promise(resolve => { complete = () => resolve(Response.json(decision, { status: 201 })) })
    }
    expect(url).toBe(path)
    const token = new Headers(init.headers).get('Authorization')
    return Response.json(token === 'Bearer next-admin' ? stoppedAgain : stopped)
  })
  confirm(await open(), 'Chỉ có ở phiên cũ')
  view.rerender(<AdminArea access={{ ...access, token: 'next-admin' }} eventId={eventId} />)
  await screen.findByRole('button', { name: 'Mở bán lại' })
  expect(oldSignal?.aborted).toBe(true)
  await act(async () => complete())
  expect(screen.queryByText('Đã mở bán lại sự kiện.')).toBeNull()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(formField(await open()).value).toBe('')
})
