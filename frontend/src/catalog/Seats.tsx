import { useEffect, useRef, useState } from 'react'
import { readList, readResource, type Access } from '../api/CatalogList'
import { bookingHref, myBookingsHref } from '../bookings/bookingLinks'
import { myBookingsPath, type BookingListEntry } from '../bookings/bookingList'
import { money } from '../bookings/format'

interface Seat { seatId: string, seatNumber: string, price: string, currency: string, status: 'AVAILABLE' | 'HELD' | 'SOLD' }
interface Inventory { sessionId: string, saleStatus: string, serverNow: string, seats: Seat[] }
const labels = { AVAILABLE: 'Còn trống', HELD: 'Đang được giữ', SOLD: 'Đã bán' }

export function Seats({sessionId, startsAt, inventoryPath, access, demo, onHeld, onSignIn, busy, setBusy}: {
  inventoryPath: string, access?: Access, demo: boolean, onSignIn: () => void,
  sessionId: string, startsAt: string, onHeld: (id: string) => void, busy: boolean, setBusy: (value: boolean) => void
}) {
  const path = '/api/v1/sessions/' + encodeURIComponent(sessionId)
  const inventoryToken = demo ? access?.token : undefined
  const inventoryUnauthorized = demo ? access?.onUnauthorized : undefined
  const [inventory, setInventory] = useState<Inventory | null>(null)
  const [attempt, retry] = useState(0)
  const [failed, setFailed] = useState(false)
  const [selected, choose] = useState<Seat | null>(null)
  const [notice, setNotice] = useState('')
  const [recovery, setRecovery] = useState<{ seatId: string; bookingId?: string } | null>(null)

  const submission = useRef<AbortController | null>(null)

  useEffect(() => {
    const request = new AbortController()
    setInventory(null)
    setFailed(false)
    choose(null)
    setBusy(false)
    async function load() {
      try {
        const data = await readResource<Inventory>(inventoryPath,
          {token: inventoryToken, onUnauthorized: inventoryUnauthorized}, request.signal)
        if (!data) return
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
  }, [attempt, inventoryPath, inventoryToken, inventoryUnauthorized, sessionId, setBusy])

  const open = inventory?.saleStatus === 'OPEN' && Date.parse(startsAt) > Date.parse(inventory.serverNow)
  function refresh(message: string) {
    setNotice(message)
    setInventory(null)
    retry(n => n + 1)
  }
  async function hold() {
    if (!open || !selected || submission.current || selected.seatId === recovery?.seatId) return
    if (!access) { onSignIn(); return }
    const { token, onUnauthorized } = access
    const request = new AbortController()
    submission.current = request
    setBusy(true)
    setNotice('')
    setRecovery(null)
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
      if (request.signal.aborted) return
      setNotice('Chưa xác nhận được kết quả giữ ghế. Đang kiểm tra đơn của bạn…')
      try {
        const orders = await readList<BookingListEntry>(myBookingsPath, { token, onUnauthorized }, request.signal)
        if (!orders || request.signal.aborted) return
        const match = orders.find(order => order.sessionId === sessionId && order.seatId === selected.seatId &&
          order.status !== 'EXPIRED')
        if (match) {
          setRecovery({ seatId: selected.seatId, bookingId: match.bookingId })
          refresh('Đã tìm thấy đơn của bạn cho ghế này.')
        } else {
          refresh('Chưa tìm thấy đơn cho ghế này. Hãy kiểm tra lại danh sách ghế.')
        }
      } catch {
        if (request.signal.aborted) return
        setRecovery({ seatId: selected.seatId })
        refresh('Chưa tra được đơn vừa giữ. Hãy kiểm tra đơn/vé trước khi đặt lại ghế này.')
      }
    } finally {
      if (!request.signal.aborted) {
        submission.current = null
        setBusy(false)
      }
    }
  }

  return <section className="seats" aria-label="Danh sách ghế">
    {notice && <p role="alert">{notice}</p>}
    {recovery && <p>{recovery.bookingId
      ? <a href={bookingHref(recovery.bookingId)}>Mở đơn hiện có</a>
      : <a href={myBookingsHref}>Kiểm tra đơn/vé</a>}</p>}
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
        <div className="seat-actions">
          {selected && <p><strong>Ghế {selected.seatNumber}</strong><span>{money(selected.price, selected.currency)}</span></p>}
          <button className="primary" disabled={!open || !selected || busy || selected.seatId === recovery?.seatId} onClick={() => void hold()}>
            {busy ? 'Đang giữ ghế…' : 'Giữ ghế'}</button>
          {!access && <small>Đăng nhập để giữ ghế.</small>}
        </div>
      </>}
  </section>
}
