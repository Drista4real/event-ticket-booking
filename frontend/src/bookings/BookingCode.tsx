import { useState } from 'react'
import { ChevronDown, Copy } from 'lucide-react'

// Only abbreviate UUIDs for display. Routes, support and clipboard use the original ID.
export function shortBookingId(id: string) {
  return /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id)
    ? (id.slice(0, 4) + '…' + id.slice(-6)).toUpperCase()
    : id
}

export function BookingCode({ id }: { id: string }) {
  const short = shortBookingId(id)
  const [message, setMessage] = useState('')
  if (short === id) return <code>{id}</code>

  async function copy() {
    try {
      await navigator.clipboard.writeText(id)
      setMessage('Đã sao chép mã đầy đủ.')
    } catch {
      setMessage('Hãy chọn mã phía trên để sao chép thủ công.')
    }
  }

  return <details className="booking-code" onToggle={() => setMessage('')}>
    <summary aria-label={'Mã đơn ' + short + ', xem mã đầy đủ'}>
      <code>{short}</code><ChevronDown size={16} aria-hidden="true" />
    </summary>
    <code>{id}</code>
    <button type="button" onClick={copy}><Copy size={16} />Sao chép mã</button>
    <span role="status">{message}</span>
  </details>
}
