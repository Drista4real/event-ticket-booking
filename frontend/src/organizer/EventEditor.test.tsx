import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { OrganizerArea } from './OrganizerArea'

const path = '/api/v1/organizer/events/mai-draft'
const coverPath = path + '/cover'
const editPath = path + '/slots'
const details = {
  id: 'mai-draft', name: 'Workshop làm gốm', state: 'DRAFT',
  description: 'Tự làm một chiếc ly', location: 'Quận 3', coverVersion: null, slots: []
}
const access = { token: 'mai-token', onUnauthorized: vi.fn() }

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function openDraft(fetcher: (url: string, options: RequestInit) => Response | Promise<Response>) {
  vi.stubGlobal('fetch', async (url: string, options: RequestInit = {}) => {
    expect(new Headers(options.headers).get('Authorization')).toBe('Bearer mai-token')
    return fetcher(url, options)
  })
  return render(<OrganizerArea access={access} eventId={details.id} />)
}

it('keeps the saved cover and draft information after an interrupted replacement and reopening', async () => {
  const savedPhoto = new Blob(['old-photo'], { type: 'image/png' })
  let uploads = 0
  const revoked = vi.fn()
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL() { return 'blob:original-cover' }
    static revokeObjectURL = revoked
  })
  const reply = (url: string, options: RequestInit) => {
    if (url === path) return Response.json({ ...details, coverVersion: 'old-version' })
    if (url === coverPath && options.method === 'PUT') {
      uploads++
      expect(options.body).toBeInstanceOf(File)
      throw new TypeError('Upload interrupted')
    }
    if (url === coverPath) return new Response(savedPhoto)
    throw new Error('Unexpected request: ' + url)
  }
  const first = openDraft(reply)
  const oldPhoto = await screen.findByRole('img', { name: 'Ảnh bìa đã lưu' })
  expect(oldPhoto.getAttribute('src')).toBe('blob:original-cover')

  const newPhoto = new File(['new-photo'], 'new.png', { type: 'image/png' })
  fireEvent.change(screen.getByLabelText('Chọn ảnh bìa'), { target: { files: [newPhoto] } })
  fireEvent.click(screen.getByRole('button', { name: 'Tải ảnh lên' }))
  expect((await screen.findByRole('alert')).textContent).toContain('Không thể tải ảnh lên')
  expect(uploads).toBe(1)
  expect(screen.getByRole('img', { name: 'Ảnh bìa đã lưu' }).getAttribute('src')).toBe('blob:original-cover')
  expect(screen.getByLabelText<HTMLInputElement>('Địa điểm').value).toBe('Quận 3')
  first.unmount()
  expect(revoked).toHaveBeenCalledWith('blob:original-cover')

  openDraft(reply)
  expect((await screen.findByRole('img', { name: 'Ảnh bìa đã lưu' })).getAttribute('src')).toBe('blob:original-cover')
  expect(screen.getByLabelText<HTMLTextAreaElement>('Mô tả').value).toBe('Tự làm một chiếc ly')
})

it('refreshes the saved cover from the same URL after replacing it and reopening', async () => {
  let coverVersion = 'old-version'
  let savedContent = 'old-image'
  const reads: string[] = []
  const file = new File(['new-png'], 'cover.png', { type: 'image/png' })
  const previewUrls = vi.fn()
    .mockReturnValueOnce('blob:old-cover')
    .mockReturnValueOnce('blob:new-cover')
    .mockReturnValueOnce('blob:reopened-cover')
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = previewUrls
    static revokeObjectURL() {}
  })
  const reply = (url: string, options: RequestInit) => {
    if (url === path) return Response.json({ ...details, coverVersion })
    if (url === coverPath && options.method === 'PUT') {
      expect(options.body).toBe(file)
      coverVersion = 'new-version'
      savedContent = 'new-image'
      return Response.json({ version: coverVersion })
    }
    if (url === coverPath && (options.method ?? 'GET') === 'GET') {
      expect(options.cache).toBe('no-store')
      reads.push(savedContent)
      return new Response(savedContent, { headers: { 'Content-Type': 'image/png' } })
    }
    throw new Error('Unexpected request: ' + url)
  }
  const first = openDraft(reply)
  expect((await screen.findByRole('img', { name: 'Ảnh bìa đã lưu' })).getAttribute('src')).toBe('blob:old-cover')
  fireEvent.change(screen.getByLabelText('Chọn ảnh bìa'), { target: { files: [file] } })
  fireEvent.click(screen.getByRole('button', { name: 'Tải ảnh lên' }))
  await waitFor(() => expect(screen.getByRole('img', { name: 'Ảnh bìa đã lưu' }).getAttribute('src')).toBe('blob:new-cover'))
  first.unmount()
  openDraft(reply)
  expect((await screen.findByRole('img', { name: 'Ảnh bìa đã lưu' })).getAttribute('src')).toBe('blob:reopened-cover')
  expect(reads).toEqual(['old-image', 'new-image', 'new-image'])
})

interface Slot {
  id: string
  startsAt: string | null
  priceVnd: string | null
  seatCount: number | null
}

function slotServer() {
  const slots: Slot[] = []
  const requests: { method: string, data?: unknown }[] = []
  let count = 0
  const reply = (url: string, options: RequestInit) => {
    if (url === path) return Response.json({ ...details, slots })
    if (url === editPath && options.method === 'POST') {
      const data = JSON.parse(String(options.body))
      requests.push({ method: 'POST', data })
      const slot = { ...data, id: 'slot-' + ++count }
      slots.push(slot)
      return Response.json(slot, { status: 201 })
    }
    const current = slots.findIndex(slot => url === editPath + '/' + slot.id)
    if (current === -1) throw new Error('Unexpected request: ' + url)
    if (options.method === 'PATCH') {
      const data = JSON.parse(String(options.body))
      requests.push({ method: 'PATCH', data })
      slots[current] = { ...slots[current], ...data }
      return Response.json(slots[current])
    }
    if (options.method === 'DELETE') {
      requests.push({ method: 'DELETE' })
      slots.splice(current, 1)
      return new Response(null, { status: 204 })
    }
    throw new Error('Unexpected request: ' + url)
  }
  return { reply, requests }
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

async function addSlot(hour: string, count: string, price: string) {
  fireEvent.click(screen.getByRole('button', { name: 'Thêm suất' }))
  fill('Ngày giờ', '2027-01-20T' + hour)
  fill('Số ghế', count)
  fill('Giá vé (VND)', price)
  fireEvent.click(screen.getByRole('button', { name: 'Lưu suất' }))
  return screen.findByRole('article', { name: new RegExp(hour) })
}

it('saves two Vietnam time slots independently, edits one count and removes a temporary slot', async () => {
  const { reply, requests } = slotServer()
  const first = openDraft(reply)
  await screen.findByRole('heading', { name: 'Suất tham dự' })
  await addSlot('19:00', '20', '150000')
  const late = await addSlot('21:00', '10', '180000')
  expect(requests.slice(0, 2)).toEqual([
    { method: 'POST', data: { startsAt: '2027-01-20T12:00:00.000Z', seatCount: 20, priceVnd: '150000' } },
    { method: 'POST', data: { startsAt: '2027-01-20T14:00:00.000Z', seatCount: 10, priceVnd: '180000' } }
  ])
  fireEvent.click(within(late).getByRole('button', { name: 'Sửa suất' }))
  expect(screen.getByLabelText<HTMLInputElement>('Ngày giờ').value).toBe('2027-01-20T21:00')
  fill('Số ghế', '12')
  fireEvent.click(screen.getByRole('button', { name: 'Lưu suất' }))
  await within(late).findByText(/A01–A12/)

  const temporary = await addSlot('22:00', '5', '50000')
  fireEvent.click(within(temporary).getByRole('button', { name: 'Bỏ suất' }))
  await screen.findByText('Đã bỏ suất.')
  expect(screen.queryByRole('article', { name: /22:00/ })).toBeNull()
  first.unmount()
  openDraft(reply)
  const early = await screen.findByRole('article', { name: /19:00/ })
  expect(within(early).getByText(/A01–A20/)).toBeDefined()
  expect(within(early).getByText(/150\.000/)).toBeDefined()
  const reopened = screen.getByRole('article', { name: /21:00/ })
  expect(within(reopened).getByText(/A01–A12/)).toBeDefined()
  expect(within(reopened).getByText(/180\.000/)).toBeDefined()
  expect(screen.queryByRole('article', { name: /22:00/ })).toBeNull()
})

it('reports malformed draft fields before sending without rounding a seventeen-digit price', async () => {
  const { reply, requests } = slotServer()
  openDraft(reply)
  fireEvent.click(await screen.findByRole('button', { name: 'Thêm suất' }))
  fill('Số ghế', '3.5')
  fill('Giá vé (VND)', '150000.50')
  fireEvent.click(screen.getByRole('button', { name: 'Lưu suất' }))
  expect(screen.getByLabelText('Giá vé (VND)').getAttribute('aria-invalid')).toBe('true')
  expect(screen.getByLabelText('Số ghế').getAttribute('aria-invalid')).toBe('true')
  expect(requests).toEqual([])

  fill('Số ghế', '20')
  fill('Giá vé (VND)', '99999999999999999')
  fireEvent.click(screen.getByRole('button', { name: 'Lưu suất' }))
  await screen.findByRole('article', { name: 'Suất chưa có giờ' })
  expect(requests).toEqual([
    { method: 'POST', data: { startsAt: null, seatCount: 20, priceVnd: '99999999999999999' } }
  ])
})
