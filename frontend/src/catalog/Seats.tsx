import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { readList, readResource, ResourceRequestError, type Access } from '../api/CatalogList'
import { bookingHref, myBookingsHref, type HoldConfirmation, type SetHoldUnresolved, type SignInToHold,
  type UnresolvedHold, type SeatChoice } from '../bookings/bookingLinks'
import { myBookingsPath, type BookingListEntry } from '../bookings/bookingList'
import { money, seatTotal, seatNumbers } from '../bookings/format'
import { time } from './EventArt'

interface Seat extends SeatChoice { status: 'AVAILABLE' | 'HELD' | 'SOLD' }
interface Inventory { sessionId: string, saleStatus: string, serverNow: string, seats: Seat[] }
const MAX_SEATS = 6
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
  const [selected, choose] = useState<SeatChoice[]>([])
  const [notice, setNotice] = useState('')
  const [recoveredOrder, setRecoveredOrder] = useState<string | null>(null)
  const reportStoppedInventory = useEffectEvent(() => onStopped(recoveredOrder ?? undefined))

  const submission = useRef<AbortController | null>(null)
  const restore = useRef<{ choice: HoldConfirmation; afterSignIn: boolean } | null>(
    resume ? {choice: resume, afterSignIn: true} : null
  )

  useEffect(() => {
    const request = new AbortController()
    setInventory(null)
    setFailed(false)
    choose([])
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
          restore.current = null
          const fresh = choice.seats.map(old => data.seats.find(seat => seat.seatId === old.seatId))
          const missing = fresh.findIndex(seat => seat?.status !== 'AVAILABLE')
          if (!isOpen(data, startsAt)) setNotice(holdNotice('SESSION_CLOSED', ''))
          else if (missing >= 0) {
            const status = fresh[missing]?.status
            const code = status === 'HELD' ? 'SEAT_HELD' : status === 'SOLD' ? 'SEAT_SOLD' : undefined
            setNotice(holdNotice(code, choice.seats[missing].seatNumber))
          } else {
            const current = fresh.filter((seat): seat is Seat => !!seat)
            choose(current)
            const changed = current.find((seat, i) =>
              money(seat.price, seat.currency) !== money(choice.seats[i].price, choice.seats[i].currency))
            if (changed) setNotice(holdNotice('PRICE_CHANGED', changed.seatNumber))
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
  const selectedIds = new Set(selected.map(seat => seat.seatId))
  const selectedUnresolved = unresolvedHolds.some(hold => hold.seats.some(seat => selectedIds.has(seat.seatId)))
  function toggle(seat: Seat) {
    choose(current => current.some(item => item.seatId === seat.seatId)
      ? current.filter(item => item.seatId !== seat.seatId)
      : current.length < MAX_SEATS ? [...current, seat] : current)
  }
  function refresh(message: string) {
    setNotice(message)
    setInventory(null)
    retry(n => n + 1)
  }
  async function hold() {
    if (!open || !selected.length || submission.current || selectedUnresolved) return
    const choice: HoldConfirmation = {eventName, sessionId, startsAt, seats: selected}
    if (!access) { onSignIn(choice); return }
    const { token, onUnauthorized } = access
    const request = new AbortController()
    const holdTarget = {sessionId, seats: selected}
    const items = selected.map(seat => ({seatId: seat.seatId, expectedPrice: seat.price}))
    submission.current = request
    setBusy(true)
    setNotice('')
    setRecoveredOrder(null)
    setHoldUnresolved(holdTarget, true)
    try {
      const response = await fetch(path + '/holds', {method: 'POST', signal: request.signal,
        headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'},
        body: JSON.stringify(items.length === 1 ? items[0] : {seats: items})})
      if (request.signal.aborted) return
      if (response.status === 401) {
        setHoldUnresolved(holdTarget, false)
        return onSignIn(choice, token)
      }
      if (response.status === 400 || response.status === 409 || response.status === 404) {
        setHoldUnresolved(holdTarget, false)
        const problem = await response.json().catch(() => ({}))
        if (request.signal.aborted) return
        if (response.status === 409 && problem.code === 'EVENT_SALES_STOPPED') {
          onStopped()
          return
        }
        if (['PRICE_CHANGED', 'SEAT_HELD', 'SEAT_SOLD'].includes(problem.code)) {
          restore.current = {choice, afterSignIn: false}
        }
        refresh(items.length === 1 || problem.code === 'SESSION_CLOSED' ? holdNotice(problem.code, selected[0].seatNumber)
          : 'Chưa giữ ghế nào. Vui lòng kiểm tra lại nhóm ghế.')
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
        const match = orders.find(order => {
          const held = order.items ?? [order]
          return order.sessionId === sessionId && order.status !== 'EXPIRED' &&
            held.length === selectedIds.size && held.every(seat => selectedIds.has(seat.seatId))
        })
        if (match) {
          setHoldUnresolved(holdTarget, false)
          setRecoveredOrder(match.bookingId)
          refresh('Đã tìm thấy đơn của bạn cho ' + (items.length > 1 ? 'nhóm ghế này.' : 'ghế này.'))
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
    {!busy && unresolvedHolds.map(hold => <p key={hold.seats[0].seatId}>Chưa rõ kết quả giữ ghế {seatNumbers(hold.seats)}.{' '}
      <a href={myBookingsHref}>Kiểm tra đơn</a></p>)}
    {failed ? <><p role="alert">Không tải được ghế của suất này.</p>
      <button className="secondary" onClick={() => retry(n => n + 1)}>Thử lại</button></> :
      !inventory ? <p role="status">Đang tải ghế…</p> : <>
        {!open ? <p role="status">Suất diễn đã đóng bán.</p> :
          !available && <p role="status">Suất diễn đã kín chỗ.</p>}
        <fieldset><legend>Chọn ghế <span className="field-hint">{time.format(new Date(startsAt))}</span></legend>
          <p className="seat-limit" aria-live="polite">{selected.length === MAX_SEATS
            ? `Đã chọn đủ ${MAX_SEATS} ghế. Bỏ chọn một ghế để đổi.` : `Chọn tối đa ${MAX_SEATS} ghế trong một đơn.`}</p>
          <div className="seat-grid">{inventory.seats.map(seat => <label className="slot" key={seat.seatId} data-status={seat.status}>
            <input type="checkbox" name="seat" disabled={!open || busy || seat.status !== 'AVAILABLE' ||
                (selected.length >= MAX_SEATS && !selectedIds.has(seat.seatId))}
              checked={selectedIds.has(seat.seatId)} onChange={() => toggle(seat)} />
            <strong>{seat.seatNumber}</strong><span>{money(seat.price, seat.currency)}</span>
            <span>{labels[seat.status]}</span>
          </label>)}</div>
        </fieldset>
        <div className="seat-actions">
          <div aria-live="polite" aria-atomic="true">
            {selected.length ? <>
              <strong>{selected.length > 1 ? selected.length + ' ghế · ' : 'Ghế '}{seatNumbers(selected)}</strong>
              <span>{money(seatTotal(selected), selected[0].currency)}</span>
            </> : <span>{available && 'Chọn ghế còn trống'}</span>}
          </div>
          <button className="primary" disabled={!open || !selected.length || busy || selectedUnresolved} onClick={() => void hold()}>
            {busy ? 'Đang giữ ghế…' : 'Giữ ghế'}</button>
          {!access && available && <small>Đăng nhập để giữ ghế.</small>}
        </div>
      </>}
  </section>
}
