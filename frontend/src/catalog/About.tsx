import { useState } from 'react'
import { BookingGuide } from './BookingGuide'
import { Armchair, ArrowUp, ArrowUpRight, Check, Plus, Search, TicketCheck } from 'lucide-react'
import { eventsHref, myBookingsHref, signInHref } from '../bookings/bookingLinks'
import { organizerEventsHref } from '../organizer/organizerApi'
import { brandName, Logo } from './Brand'

export function scrollToSection(id: string) {
  requestAnimationFrame(() =>
    document.getElementById(id)?.scrollIntoView?.({
      behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      block: 'start',
    })
  )
}
const steps = [
  ['Khám phá sự kiện', 'Tìm theo tên hoặc lọc theo ngày, rồi mở sự kiện bạn thích.', Search],
  ['Chọn suất và chỗ ngồi', 'Chọn giờ phù hợp, chọn ghế còn trống rồi xác nhận giữ ghế.', Armchair],
  ['Nhận vé điện tử', 'Sau khi thanh toán thành công, mở Đơn của tôi để xem vé.', TicketCheck],
] as const
const faq = [
  [
    'Tôi có cần tài khoản để đặt vé?',
    'Bạn có thể xem sự kiện, chọn suất và ghế trước khi đăng nhập. Để giữ ghế, hãy đăng nhập hoặc tạo tài khoản.',
  ],
  [
    'Ghế được giữ đến khi nào?',
    'Sau khi giữ ghế thành công, đơn sẽ hiển thị thời gian còn lại. Hãy hoàn tất thanh toán trước khi đồng hồ về 0.',
  ],
  [
    'Tôi tìm vé đã mua ở đâu?',
    'Đăng nhập bằng tài khoản đã dùng để đặt vé. Mở Đơn của tôi, chọn đơn đã xác nhận rồi bấm Xem vé.',
  ],
  [
    'Tôi chưa nhận được thư đặt lại mật khẩu thì sao?',
    'Kiểm tra địa chỉ đã nhập và thư rác. Nếu cần, hãy gửi lại yêu cầu và dùng liên kết trong thư mới nhất.',
  ],
]
export function About({ signedIn, reset }: { signedIn: boolean; reset: () => void }) {
  const [step, set] = useState(0)
  return (
    <>
      <section className="wrap section guide show" id="guide">
        <div className="explain">
          <h2>Đặt vé trong ba bước</h2>
          {steps.map(([t, d, Icon], i) => (
            <button key={t} onClick={() => set(i)} aria-expanded={step === i} aria-disabled={step === i}>
              <i>
                <Icon size={22} />
              </i>
              <div>
                <h3>{t}</h3>
                {step === i && <p>{d}</p>}
              </div>
              {i === step ? <Check size={19} /> : <Plus size={19} />}
            </button>
          ))}
        </div>
        <BookingGuide step={step} />
      </section>
      <section className="wrap section org show">
        <span className="art">
          <span className="bg-festival" />
        </span>
        <div>
          <h2>
            Bạn có sự kiện
            <br />
            sắp diễn ra?
          </h2>
          <p>Đăng nhập bằng tài khoản nhà tổ chức để quản lý sự kiện.</p>
          <a className="btn white" href={organizerEventsHref}>
            Dành cho nhà tổ chức <ArrowUpRight size={19} />
          </a>
        </div>
      </section>
      <section className="wrap section common show" id="faq">
        <h2>Câu hỏi thường gặp</h2>
        <div>
          {faq.map(([q, a]) => (
            <details key={q} name="answers">
              <summary>
                {q}
                <Plus size={20} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
      <footer>
        <div className="wrap">
          <div className="footgrid">
            <div>
              <Logo dark footer />
              <p>Âm nhạc, nghệ thuật và những cuộc hẹn đáng nhớ.</p>
            </div>
            <div>
              <b>Khám phá</b>
              <button onClick={reset}>Xem tất cả sự kiện</button>
              <a
                href={eventsHref}
                onClick={() => {
                  document.documentElement.scrollTop = 0
                }}
              >
                Trang chủ
              </a>
            </div>
            <div>
              <b>Tài khoản</b>
              {signedIn ? (
                <a href={myBookingsHref}>Xem vé đã mua</a>
              ) : (
                <>
                  <a href={signInHref}>Đăng nhập tài khoản</a>
                  <a href="#/register">Đăng ký</a>
                </>
              )}
            </div>
            <div>
              <b>Hỗ trợ</b>
              <button onClick={() => scrollToSection('guide')}>Hướng dẫn đặt vé</button>
              <button onClick={() => scrollToSection('faq')}>Câu hỏi thường gặp</button>
              <a href="#/forgot-password">Quên mật khẩu</a>
            </div>
          </div>
          <div className="bottom">
            <span>© {new Date().getFullYear()} {brandName}</span>
            <button className="circle" aria-label="Về đầu trang" onClick={() => scrollToSection('root')}>
              <ArrowUp />
            </button>
          </div>
        </div>
      </footer>
    </>
  )
}
