import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import CheckIn from './CheckIn'
import { TicketPass } from './TicketPass'

const code = '6068cda7-7154-46e3-a32f-84f5ab5511f1'
const access = { token: 'operator', onUnauthorized: vi.fn() }
const session = { sessionId: 'evening', startsAt: '2027-01-20T12:00:00Z' }
const show = { name: 'Thử nghiệm', sessions: [session] }
const used = { checkedInAt: '2027-01-20T11:10:00Z' }

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

async function gate() {
  render(<CheckIn access={access} eventId="music" back="#/admin" />)
  fireEvent.change(await screen.findByLabelText('Suất diễn'), {target: {value: 'evening'}})
}
function submit() {
  fireEvent.change(screen.getByLabelText('Mã vào cửa'), {target: {value: code}})
  fireEvent.click(screen.getByRole('button', {name:'Kiểm tra vé'}))
}

it('does not fetch until requested and refreshes the used state on reopening', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json({code})).mockResolvedValueOnce(Response.json(used))
  vi.stubGlobal('fetch', fetch)
  render(<TicketPass access={access} ticketId="id" seat="A01" />)
  expect(fetch).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Hiện mã QR'))
  expect(await screen.findByText(code)).toBeTruthy()
  fireEvent.click(screen.getByText('Thu gọn'))
  fireEvent.click(screen.getByText('Hiện mã QR'))
  expect(await screen.findByText(/Đã vào cửa/)).toBeTruthy()
  expect(screen.queryByText(code)).toBeNull()
})

it('never assumes admission after losing the response or receiving a duplicate', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json(show)).mockRejectedValueOnce(Error())
    .mockResolvedValueOnce(Response.json({...used, status:'ALREADY_USED', seatNumber:'A01'}))
  vi.stubGlobal('fetch', fetch)
  await gate()
  submit()
  expect((await screen.findByRole('alert')).textContent).toContain('Chưa xác nhận')
  submit()
  expect(await screen.findByText('Vé đã sử dụng')).toBeTruthy()
  expect(screen.queryByText('Được vào cửa')).toBeNull()
  expect(fetch).toHaveBeenCalledTimes(3)
})

it('denies a wrong session and discards a revoked session', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json(show))
    .mockResolvedValueOnce(Response.json({code:'INVALID_TICKET'},{status:409}))
    .mockResolvedValueOnce(new Response(null,{status:401})))
  await gate()
  submit()
  expect((await screen.findByRole('alert')).textContent).toContain('không thuộc suất')
  submit()
  await waitFor(()=>expect(access.onUnauthorized).toHaveBeenCalledOnce())
})

it('stops a late camera stream when the gate is closed', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json(show)))
  let grant!: (stream: unknown) => void
  const stop = vi.fn()
  const camera = vi.fn(() => new Promise(resolve => { grant = resolve }))
  vi.stubGlobal('navigator', {mediaDevices:{getUserMedia:camera}})
  await gate()
  fireEvent.click(screen.getByText('Mở camera quét QR'))
  await waitFor(()=>expect(camera).toHaveBeenCalled())
  cleanup()
  grant({getTracks:()=>[{stop}]})
  await waitFor(()=>expect(stop).toHaveBeenCalled())
})
