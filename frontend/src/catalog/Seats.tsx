import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { readList, readResource, ResourceRequestError, type Access } from '../api/CatalogList'
import { bookingHref, myBookingsHref, type HoldConfirmation, type SetHoldUnresolved, type SignInToHold,
  type UnresolvedHold } from '../bookings/bookingLinks'
import { myBookingsPath, type BookingListEntry } from '../bookings/bookingList'
import { money } from '../bookings/format'
import { time } from './EventArt'

interface Seat { seatId: string, seatNumber: string, price: string, currency: string, status: 'AVAILABLE' | 'HELD' | 'SOLD' }
interface Inventory { sessionId: string, saleStatus: string, serverNow: string, seats: Seat[] }
type SeatChoice = Pick<Seat, 'seatId' | 'seatNumber' | 'price' | 'currency'>
const labels = { AVAILABLE: 'Còn trống', HELD: 'Đang được giữ', SOLD: 'Đã bán' }

function isOpen(inventory: Inventory | null, startsAt: string) {
  return inventory?.saleStatus === 'OPEN' && Date.parse(startsAt) > Date.parse(inventory.serverNow)
}

function holdNotice(code: string | undefined, seat: string) {
  switch (code) {
    case 'SEAT_HELD': return 'Ghế ' + seat + ' vừa được người khác giữ. Vui lòng chọn ghế khác.'
    case 'SEAT_SOLD': return 'Ghế ' + seat + ' đã bán. Vui lòng chọn ghế khác.'
    case 'SESSION_CLOSED': return 'Suất diễn đã đóng bán. Vui lòng chọn suất khác.'
    case 'PRICE_CHANGED': return 'Giá ghế ' + seat + ' đã thay đổi. Xem giá mới trước khi giữ ghế.'
    default: return 'Ghế hoặc suất diễn đã thay đổi. Vui lòng kiểm tra lại danh sách.'
  }
}

export function Seats({sessionId, startsAt, eventName, inventoryPath, access, demo, onHeld, onSignIn, onStopped,
  resume, onResumeHandled, busy, setBusy, unresolvedHolds, setHoldUnresolved}: {
  inventoryPath: string, access?: Access, demo: boolean, onSignIn: SignInToHold,
  eventName: string, resume?: HoldConfirmation, onResumeHandled?: () => void,
  onStopped: (bookingId?: string) => void,
  unresolvedHolds: UnresolvedHold[], setHoldUnresolved: SetHoldUnresolved,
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
  const [recoveredOrder, setRecoveredOrder] = useState<string | null>(null)
  const reportStoppedInventory = useEffectEvent(() => onStopped(recoveredOrder ?? undefined))

  const submission = useRef<AbortController | null>(null)
  const restore = useRef<{ choice: SeatChoice; afterSignIn: boolean } | null>(
    resume ? {choice: resume, afterSignIn: true} : null
  )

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
        if (request.signal.aborted) return
        const pending = restore.current
        if (pending) {
          const { choice, afterSignIn } = pending
          const fresh = data.seats.find(seat => seat.seatId === choice.seatId)
          restore.current = null
          if (!isOpen(data, startsAt)) setNotice(holdNotice('SESSION_CLOSED', choice.seatNumber))
          else if (fresh?.status === 'AVAILABLE') {
            choose(fresh)
            if (money(fresh.price, fresh.currency) !== money(choice.price, choice.currency)) {
              setNotice(holdNotice('PRICE_CHANGED', choice.seatNumber))
            }
          } else {
            const code = fresh?.status === 'HELD' ? 'SEAT_HELD' : fresh?.status === 'SOLD' ? 'SEAT_SOLD' : undefined
            setNotice(holdNotice(code, choice.seatNumber))
          }
          if (afterSignIn) onResumeHandled?.()
        }
        setInventory(data)
      } catch (error) {
        if (request.signal.aborted) return
        if (error instanceof ResourceRequestError && error.status === 410) reportStoppedInventory()
        else setFailed(true)
      }
    }
    void load()
    return () => {
      request.abort()
      submission.current?.abort()
      submission.current = null
    }
  }, [attempt, inventoryPath, inventoryToken, inventoryUnauthorized, sessionId, startsAt, onResumeHandled, setBusy])

  const open = isOpen(inventory, startsAt)
  const available = open && inventory?.seats.some(seat => seat.status === 'AVAILABLE')
  const selectedUnresolved = unresolvedHolds.some(hold => hold.seatId === selected?.seatId)
  function refresh(message: string) {
    setNotice(message)
    setInventory(null)
    retry(n => n + 1)
  }
  async function hold() {
    if (!open || !selected || submission.current || selectedUnresolved) return
    const choice: HoldConfirmation = {eventName, sessionId, startsAt, seatId: selected.seatId,
      seatNumber: selected.seatNumber, price: selected.price, currency: selected.currency}
    if (!access) { onSignIn(choice); return }
    const { token, onUnauthorized } = access
    const request = new AbortController()
    const holdTarget = {sessionId, seatId: choice.seatId, seatNumber: choice.seatNumber}
    submission.current = request
    setBusy(true)
    setNotice('')
    setRecoveredOrder(null)
    setHoldUnresolved(holdTarget, true)
    try {
      const response = await fetch(path + '/holds', {method: 'POST', signal: request.signal,
        headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'},
        body: JSON.stringify({seatId: choice.seatId, expectedPrice: choice.price})})
      if (request.signal.aborted) return
      if (response.status === 401) {
        setHoldUnresolved(holdTarget, false)
        return onSignIn(choice, token)
      }
      if (response.status === 409 || response.status === 404) {
        setHoldUnresolved(holdTarget, false)
        const problem = await response.json().catch(() => ({}))
        if (request.signal.aborted) return
        if (response.status === 409 && problem.code === 'EVENT_SALES_STOPPED') {
          onStopped()
          return
        }
        if (problem.code === 'PRICE_CHANGED') restore.current = {choice, afterSignIn: false}
        refresh(holdNotice(problem.code, choice.seatNumber))
        return
      }
      if (response.status !== 201) throw Error()
      const receipt = await response.json()
      if (!receipt.bookingId) throw Error()
      if (!request.signal.aborted) {
        setHoldUnresolved(holdTarget, false)
        onHeld(receipt.bookingId)
      }
    } catch {
      if (request.signal.aborted) return
      setNotice('Chưa xác nhận được kết quả giữ ghế. Đang kiểm tra đơn của bạn…')
      try {
        const orders = await readList<BookingListEntry>(myBookingsPath, { token, onUnauthorized }, request.signal)
        if (!orders || request.signal.aborted) return
        const match = orders.find(order => order.sessionId === sessionId && order.seatId === choice.seatId &&
          order.status !== 'EXPIRED')
        if (match) {
          setHoldUnresolved(holdTarget, false)
          setRecoveredOrder(match.bookingId)
          refresh('Đã tìm thấy đơn của bạn cho ghế này.')
        } else {
          refresh('Chưa tìm thấy đơn cho ghế này. Hãy kiểm tra đơn trước khi giữ lại.')
        }
      } catch {
        if (request.signal.aborted) return
        refresh('Chưa tra được đơn vừa giữ. Hãy kiểm tra đơn trước khi giữ lại.')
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
    {recoveredOrder && <p><a href={bookingHref(recoveredOrder)}>Mở đơn hiện có</a></p>}
    {!busy && unresolvedHolds.map(hold => <p key={hold.seatId}>Chưa rõ kết quả giữ ghế {hold.seatNumber}.{' '}
      <a href={myBookingsHref}>Kiểm tra đơn</a></p>)}
    {failed ? <><p role="alert">Không tải được ghế của suất này.</p>
      <button className="secondary" onClick={() => retry(n => n + 1)}>Thử lại</button></> :
      !inventory ? <p role="status">Đang tải ghế…</p> : <>
        {!open ? <p role="status">Suất diễn đã đóng bán.</p> :
          !available && <p role="status">Suất diễn đã kín chỗ.</p>}
        <fieldset><legend>Chọn ghế <span className="field-hint">{time.format(new Date(startsAt))}</span></legend>
          <div className="seat-grid">{inventory.seats.map(seat => <label className="slot" key={seat.seatId} data-status={seat.status}>
            <input type="radio" name="seat" disabled={!open || busy || seat.status !== 'AVAILABLE'}
              checked={selected?.seatId === seat.seatId} onChange={() => choose(seat)} />
            <strong>{seat.seatNumber}</strong><span>{money(seat.price, seat.currency)}</span>
            <span>{labels[seat.status]}</span>
          </label>)}</div>
        </fieldset>
        <div className="seat-actions">
          {selected ? <p><strong>Ghế {selected.seatNumber}</strong><span>{money(selected.price, selected.currency)}</span></p> :
            <span>{available && 'Chọn một ghế còn trống'}</span>}
          <button className="primary" disabled={!open || !selected || busy || selectedUnresolved} onClick={() => void hold()}>
            {busy ? 'Đang giữ ghế…' : 'Giữ ghế'}</button>
          {!access && available && <small>Đăng nhập để giữ ghế.</small>}
        </div>
      </>}
  </section>
}
