import type { Access } from '../api/CatalogList'
import { CoverEditor } from './CoverEditor'
import { EventForm } from './EventForm'
import type { OrganizerEvent, OrganizerEventDetails } from './organizerApi'
import { SlotsEditor } from './SlotsEditor'

export function EventEditor({ access, path, event, onSaved }: {
  access: Access, path: string, event: OrganizerEventDetails, onSaved: (event: OrganizerEvent) => void
}) {
  return <div className="organizer-workspace">
    <div className="organizer-panel">
      <p className="organizer-state">{event.state === 'DRAFT' ? 'Bản nháp' : 'Đã xuất bản'}</p>
      <h2>Thông tin sự kiện</h2>
      <EventForm access={access} path={path} event={event} onSaved={onSaved} />
    </div>
    <div className="organizer-sections">
      <CoverEditor access={access} path={path + '/cover'} initialVersion={event.coverVersion} />
      <SlotsEditor access={access} path={path + '/slots'} initialSlots={event.slots ?? []}
        readOnly={event.state === 'PUBLISHED'} />
    </div>
  </div>
}
