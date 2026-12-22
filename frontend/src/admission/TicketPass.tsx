import { useId, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { CheckCircle, Copy, QrCode } from 'lucide-react'
import { CatalogResource, type Access } from '../api/CatalogList'
import { showTime } from '../bookings/format'
import './admission.css'

type Entry = { code: string | null; checkedInAt: string | null }

function EntryCode({ code, seat }: { code: string; seat: string }) {
  const [notice, setNotice] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setNotice('Đã sao chép mã.')
    } catch {
      setNotice('Hãy chọn và sao chép mã bên trên.')
    }
  }
  return <div className="entry-content">
    <QRCodeSVG className="entry-qr" value={code} size={198} level="M" marginSize={4}
      role="img" aria-label={'Mã QR ghế ' + seat} />
    <div>
      <strong>Mã vào cửa</strong>
      <span className="entry-value">{code}</span>
      <button type="button" className="secondary" onClick={copy}><Copy size={17} />Sao chép</button>
      <span role="status">{notice}</span>
      <p>Chỉ trình mã này tại cửa. Mỗi vé dùng một lần.</p>
    </div>
  </div>
}

export function TicketPass({ access, ticketId, seat }: { access: Access; ticketId: string; seat: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return <div className="ticket-entry">
    <button type="button" className="secondary" aria-expanded={open} aria-controls={id}
      aria-label={(open ? 'Thu gọn' : 'Hiện mã QR') + ' ghế ' + seat} onClick={() => setOpen(!open)}>
      <QrCode size={19} />{open ? 'Thu gọn' : 'Hiện mã QR'}
    </button>
    <div id={id}>
      {open && <CatalogResource<Entry> {...access} path={'/tickets/' + encodeURIComponent(ticketId) + '/entry'} noun="mã vào cửa">
        {entry => entry.checkedInAt
          ? <p className="entry-used"><CheckCircle size={19} />Đã vào cửa lúc {showTime.format(new Date(entry.checkedInAt))}</p>
          : entry.code ? <EntryCode code={entry.code} seat={seat} /> : <p role="alert">Không tìm thấy mã vào cửa.</p>}
      </CatalogResource>}
    </div>
  </div>
}
