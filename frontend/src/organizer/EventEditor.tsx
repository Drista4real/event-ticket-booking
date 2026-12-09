import { useState } from 'react'
import type { Access } from '../api/CatalogList'
import { CoverEditor } from './CoverEditor'
import { EventForm } from './EventForm'
import type { OrganizerEvent, OrganizerEventDetails } from './organizerApi'
import { PublishEvent, type PublishIssue } from './PublishEvent'
import { SlotsEditor } from './SlotsEditor'

export function EventEditor({ access, path, event, onSaved }: Readonly<{
  access: Access, path: string, event: OrganizerEventDetails, onSaved: (event: OrganizerEvent) => void
}>) {
  const [editingDetails, setEditingDetails] = useState(false)
  const [editingCover, setEditingCover] = useState(false)
  const [editingSlots, setEditingSlots] = useState(false)
  const [busy, setBusy] = useState(false)
  const [issues, setIssues] = useState<PublishIssue[]>([])

  return <div className="organizer-workspace">
    <div className="organizer-panel">
      <PublishEvent access={access} path={path} event={event} onBusy={setBusy}
        blocked={editingDetails || editingCover || editingSlots}
        onPublished={() => onSaved({ ...event, state: 'PUBLISHED' })} onIssues={setIssues} />
      <h2>Thông tin sự kiện</h2>
      <EventForm access={access} path={path} event={event} locked={busy}
        onEditingChange={setEditingDetails} issues={issues} onSaved={saved => {
          setIssues(previous => previous.filter(issue => issue.slotId || issue.field === 'slots'))
          onSaved(saved)
        }} />
    </div>
    <div className="organizer-sections">
      <CoverEditor access={access} path={path + '/cover'} initialVersion={event.coverVersion}
        locked={busy} onEditingChange={setEditingCover} />
      <SlotsEditor access={access} path={path + '/slots'} initialSlots={event.slots ?? []}
        readOnly={event.state === 'PUBLISHED'} publishing={busy} onEditingChange={setEditingSlots}
        issues={issues} onSlotChanged={slotId => {
          setIssues(previous => previous.filter(issue => issue.slotId !== slotId && issue.field !== 'slots'))
        }} />
    </div>
  </div>
}
