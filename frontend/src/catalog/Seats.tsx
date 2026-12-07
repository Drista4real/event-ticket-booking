import { useEffect, useRef, useState } from 'react'
import type { Access } from '../api/CatalogList'
import { money } from '../bookings/format'

interface Seat { seatId: string, seatNumber: string, price: string, currency: string, status: 'AVAILABLE' | 'HELD' | 'SOLD' }
interface Inventory { sessionId: string, saleStatus: string, serverNow: string, seats: Seat[] }
const labels = { AVAILABLE: 'Còn trống', HELD: 'Đang được giữ', SOLD: 'Đã bán' }

export function Seats({sessionId, startsAt, token, onUnauthorized, onHeld, busy, setBusy}: Access & {
  sessionId: string, startsAt: string, onHeld: (id: string) => void, busy: boolean, setBusy: (value: boolean) => void
}) {
  const path = '/api/v1/sessions/' + encodeURIComponent(sessionId)
  const [inventory, setInventory] = useState<Inventory | null>(null)
  const [attempt, retry] = useState(0)
  const [failed, setFailed] = useState(false)
  const [selected, choose] = useState<Seat | null>(null)
  const [notice, setNotice] = useState('')

  const submission = useRef<AbortController | null>(null)

  useEffect(() => {
    const request = new AbortController()
    setInventory(null)
    setFailed(false)
    choose(null)
    setBusy(false)
    async function load() {
      try {
        const response = await fetch(path + '/seats', {headers: {Authorization: 'Bearer ' + token},
          signal: request.signal, cache: 'no-store'})
        if (request.signal.aborted) return
        if (response.status === 401) return onUnauthorized()
        if (!response.ok) throw Error()
        const data: Inventory = await response.json()
        if (data.sessionId !== sessionId || !Array.isArray(data.seats)) throw Error()
        if (!request.signal.aborted) setInventory(data)
      } catch {
        if (!request.signal.aborted) setFailed(true)
      }
    }
    void load()
    return () => {
      request.abort()
      submission.current?.abort()
      submission.current = null
    }
  }, [attempt, path, sessionId, token, onUnauthorized, setBusy])

  const open = inventory?.saleStatus === 'OPEN' && Date.parse(startsAt) > Date.parse(inventory.serverNow)
  function refresh(message: string) {
    setNotice(message)
    setInventory(null)
    retry(n => n + 1)
  }
  async function hold() {
    if (!open || !selected || submission.current) return
    const request = new AbortController()
    submission.current = request
    setBusy(true)
    setNotice('')
    try {
      const response = await fetch(path + '/holds', {method: 'POST', signal: request.signal,
        headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'},
        body: JSON.stringify({seatId: selected.seatId})})
      if (request.signal.aborted) return
      if (response.status === 401) return onUnauthorized()
      if (response.status === 409 || response.status === 404) {
        const problem = await response.json().catch(() => ({}))
        if (request.signal.aborted) return
        const seat = 'Ghế ' + selected.seatNumber
        const messages: Record<string, string> = {
          SEAT_HELD: seat + ' vừa được người khác giữ. Vui lòng chọn ghế khác.',
          SEAT_SOLD: seat + ' đã bán. Vui lòng chọn ghế khác.',
          SESSION_CLOSED: 'Suất diễn đã đóng bán. Vui lòng chọn suất khác.'
        }
        refresh(messages[problem.code] ?? 'Ghế hoặc suất diễn đã thay đổi. Vui lòng kiểm tra lại danh sách.')
        return
      }
      if (response.status !== 201) throw Error()
      const receipt = await response.json()
      if (!receipt.bookingId) throw Error()
      if (!request.signal.aborted) onHeld(receipt.bookingId)
    } catch {
      if (!request.signal.aborted) refresh('Chưa xác nhận được kết quả giữ ghế. Danh sách ghế đang được cập nhật.')
    } finally {
      if (!request.signal.aborted) {
        submission.current = null
        setBusy(false)
      }
    }
  }

  return <section className="seats" aria-label="Danh sách ghế">
    {notice && <p role="alert">{notice}</p>}
    {failed ? <><p role="alert">Không tải được ghế của suất này.</p>
      <button className="secondary" onClick={() => retry(n => n + 1)}>Thử lại</button></> :
      !inventory ? <p role="status">Đang tải ghế…</p> : <>
        {!open ? <p role="status">Suất diễn đã đóng bán.</p> :
          !inventory.seats.some(seat => seat.status === 'AVAILABLE') && <p role="status">Suất diễn đã kín chỗ.</p>}
        <fieldset><legend>Chọn ghế</legend>
          {inventory.seats.map(seat => <label className="slot" key={seat.seatId}>
            <input type="radio" name="seat" disabled={!open || busy || seat.status !== 'AVAILABLE'}
              checked={selected?.seatId === seat.seatId} onChange={() => choose(seat)} />
            <strong>{seat.seatNumber}</strong><span>{money(seat.price, seat.currency)} · {labels[seat.status]}</span>
          </label>)}
        </fieldset>
        <button className="primary" disabled={!open || !selected || busy} onClick={() => void hold()}>
          {busy ? 'Đang giữ ghế…' : 'Giữ ghế'}</button>
      </>}
  </section>
}
