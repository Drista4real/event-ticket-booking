import { Armchair, ArrowUpRight, Check, CircleCheck, MousePointer2, Search, Ticket } from 'lucide-react'

const examples = [
  'Tìm “làm gốm” và mở Workshop làm gốm trong kết quả.',
  'Chọn suất 19:00, ghế A01, rồi nhấn Giữ ghế.',
  'Trong Đơn của tôi, chọn Xem vé cho suất 19:00, ghế A01 đã xác nhận.',
]

export function BookingGuide({ step }: { step: number }) {
  return (
    <div className="print" role="img" aria-label={'Minh họa bước ' + (step + 1) + '. ' + examples[step]}>
      <span className="star">✦</span>
      <div className="walkthrough" key={step}>
        <div className="walk-label">
          <span>Minh họa</span>
          <span>{step + 1} / 3</span>
        </div>
        {step === 0 ? (
          <>
            <div className="walk-search">
              <Search /> làm gốm
              <span />
            </div>
            <div className="walk-result">
              <span className="bg-ceramic" />
              <div>
                <strong>Workshop làm gốm</strong>
                <span>05/01 · 2 suất</span>
              </div>
              <ArrowUpRight />
              <MousePointer2 className="walk-pointer" />
            </div>
          </>
        ) : step === 1 ? (
          <>
            <div className="walk-options">
              <strong>Chọn giờ</strong>
              <span className="chosen">
                <Check />
                19:00
              </span>
              <span>21:00</span>
            </div>
            <div className="walk-options">
              <strong>Chọn ghế</strong>
              <span className="chosen">
                <Armchair />
                A01
              </span>
              <span>A02</span>
            </div>
            <div className="walk-action">
              <span>Giữ ghế</span>
              <MousePointer2 className="walk-pointer" />
            </div>
          </>
        ) : (
          <>
            <strong className="walk-orders">
              <Ticket />
              Đơn của tôi
            </strong>
            <div className="walk-order">
              <strong>Workshop làm gốm</strong>
              <span>19:00 · Ghế A01</span>
            </div>
            <div className="walk-action">
              <strong>
                <CircleCheck />
                Đã xác nhận
              </strong>
              <span>
                Xem vé <ArrowUpRight />
              </span>
              <MousePointer2 className="walk-pointer" />
            </div>
          </>
        )}
      </div>
      <i className="spark">✦</i>
    </div>
  )
}
