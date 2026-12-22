import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { BookingCode, shortBookingId } from './BookingCode'

const id = '7b61012f-261b-4687-b8a1-2aea1b00e21a'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('abbreviates only UUIDs and keeps the distinguishing end of the ID', () => {
  expect(shortBookingId(id)).toBe('7B61…00E21A')
  expect(shortBookingId(id.slice(0, -1) + 'b')).toBe('7B61…00E21B')
  expect(shortBookingId('lan-original-a01')).toBe('lan-original-a01')
})

it('leaves the full ID available for manual copying if clipboard access fails', async () => {
  const clipboard = { writeText: vi.fn().mockRejectedValue(new Error('denied')) }
  vi.stubGlobal('navigator', {clipboard})
  render(<BookingCode id={id} />)
  fireEvent.click(screen.getByText('7B61…00E21A'))
  fireEvent.click(screen.getByRole('button', {name: 'Sao chép mã'}))
  expect(await screen.findByText(/sao chép thủ công/)).toBeDefined()
  expect(clipboard.writeText).toHaveBeenCalledWith(id)
  expect(screen.getByText(id)).toBeDefined()
})
