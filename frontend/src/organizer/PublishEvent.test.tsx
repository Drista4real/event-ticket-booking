import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { OrganizerArea } from './OrganizerArea'

const draftPath = '/api/v1/organizer/events/workshop'
const early = { id: 'early', startsAt: '2027-01-20T12:00:00Z', priceVnd: '150000', seatCount: 20 }
const late = { id: 'late', startsAt: '2027-01-20T14:00:00Z', priceVnd: '180000', seatCount: 12 }
const draft = {
  id: 'workshop', name: 'Workshop làm gốm', description: 'Tự làm một chiếc ly', location: 'Quận 3',
  state: 'DRAFT', coverVersion: null, slots: [early, late]
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function openDraft(handler: (url: string, options: RequestInit) => Response | Promise<Response>) {
  vi.stubGlobal('fetch', async (url: string, options: RequestInit = {}) => {
    expect(new Headers(options.headers).get('Authorization')).toBe('Bearer mai-test-token')
    return handler(url, options)
  })
  render(<OrganizerArea access={{ token: 'mai-test-token', onUnauthorized: vi.fn() }} eventId="workshop" />)
}

function startPublish() {
  fireEvent.click(screen.getByRole('button', { name: 'Xuất bản' }))
  return screen.getByRole('button', { name: 'Xác nhận xuất bản' })
}

it('requires saved event fields, slots and cover selection before confirming', async () => {
  let details = draft
  let publishCalls = 0
  openDraft((url, options) => {
    if (url === draftPath && options.method === 'PATCH') {
      details = { ...details, ...JSON.parse(String(options.body)) }
      return Response.json(details)
    }
    if (url === draftPath) return Response.json(details)
    if (url === draftPath + '/publish') publishCalls++
    throw new Error('Unexpected URL: ' + url)
  })
  const publish = await screen.findByRole<HTMLButtonElement>('button', { name: 'Xuất bản' })
  expect(publish.disabled).toBe(false)
  fireEvent.change(screen.getByLabelText('Mô tả'), { target: { value: 'Mang sản phẩm về' } })
  expect(publish.disabled).toBe(true)
  fireEvent.click(publish)
  expect(screen.queryByRole('button', { name: 'Xác nhận xuất bản' })).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }))
  await screen.findByText('Đã lưu bản nháp.')
  expect(publish.disabled).toBe(false)
  fireEvent.click(screen.getByRole('button', { name: 'Thêm suất' }))
  expect(publish.disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Hủy' }))
  expect(publish.disabled).toBe(false)
  fireEvent.change(screen.getByLabelText('Chọn ảnh bìa'), {
    target: { files: [new File(['cover'], 'cover.png', { type: 'image/png' })] }
  })
  expect(publish.disabled).toBe(true)
  fireEvent.change(screen.getByLabelText('Chọn ảnh bìa'), { target: { files: [] } })
  expect(publish.disabled).toBe(false)
  expect(publishCalls).toBe(0)
})

it('shows validation next to the specific invalid timeslot and leaves the draft editable', async () => {
  openDraft((url) => {
    if (url === draftPath) return Response.json({ ...draft, slots: [early, { ...late, priceVnd: null }] })
    if (url === draftPath + '/publish') {
      return Response.json({ errors: [{ field: 'priceVnd', slotId: 'late' }] }, { status: 422 })
    }
    throw new Error('Unexpected URL: ' + url)
  })
  await screen.findByRole('button', { name: 'Xuất bản' })
  fireEvent.click(startPublish())
  const lateCard = screen.getByRole('article', { name: /21:00/ })
  await within(lateCard).findByText('Nhập giá vé VND lớn hơn 0.')
  expect(within(screen.getByRole('article', { name: /19:00/ })).queryByText('Nhập giá vé VND lớn hơn 0.')).toBeNull()
  expect(within(lateCard).getByRole<HTMLButtonElement>('button', { name: 'Sửa suất' }).disabled).toBe(false)
  expect(screen.queryByRole('link', { name: 'Xem trang sự kiện' })).toBeNull()
})

it('submits one publish while confirmation is busy and displays the published lock', async () => {
  let calls = 0
  let finish!: (response: Response) => void
  openDraft((url, options) => {
    if (url === draftPath) return Response.json(draft)
    if (url === draftPath + '/publish') {
      expect(options.method).toBe('POST')
      expect(options.body).toBeUndefined()
      calls++
      return new Promise(resolve => { finish = resolve })
    }
    throw new Error('Unexpected URL: ' + url)
  })
  await screen.findByRole('button', { name: 'Xuất bản' })
  const confirm = startPublish()
  fireEvent.click(confirm)
  fireEvent.click(confirm)
  expect(calls).toBe(1)
  expect(screen.getByLabelText<HTMLInputElement>('Địa điểm').readOnly).toBe(true)
  await act(async () => finish(Response.json({ id: draft.id, state: 'PUBLISHED' })))

  const publicLink = await screen.findByRole('link', { name: 'Xem trang sự kiện' })
  expect(publicLink.getAttribute('href')).toBe('#/events/workshop')
  expect(document.activeElement).toBe(publicLink)
  expect(screen.getByLabelText<HTMLInputElement>('Tên sự kiện').readOnly).toBe(true)
  expect(screen.getByLabelText<HTMLInputElement>('Địa điểm').readOnly).toBe(true)
  expect(screen.getByLabelText<HTMLTextAreaElement>('Mô tả').readOnly).toBe(false)
  expect(screen.queryByRole('button', { name: 'Sửa suất' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Thêm suất' })).toBeNull()
  expect(screen.getByLabelText<HTMLInputElement>('Chọn ảnh bìa').disabled).toBe(false)
})

it('reads the persisted state after a lost publish response before offering another action', async () => {
  let submitted = false
  let reads = 0
  openDraft((url) => {
    if (url === draftPath) {
      reads++
      return Response.json({ ...draft, state: submitted ? 'PUBLISHED' : 'DRAFT' })
    }
    if (url === draftPath + '/publish') {
      submitted = true
      throw new TypeError('Connection lost after publishing')
    }
    throw new Error('Unexpected URL: ' + url)
  })
  await screen.findByRole('button', { name: 'Xuất bản' })
  fireEvent.click(startPublish())
  await screen.findByRole('link', { name: 'Xem trang sự kiện' })
  expect(reads).toBe(2)
  expect(screen.queryByRole('button', { name: 'Xuất bản' })).toBeNull()
})
