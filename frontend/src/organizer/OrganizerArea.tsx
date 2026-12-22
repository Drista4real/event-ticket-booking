import { useEffect, useRef, useState } from 'react'
import type { Access } from '../api/CatalogList'
import { EventEditor } from './EventEditor'
import { EventForm } from './EventForm'
import {
  organizerEventHref, organizerEventsHref, organizerEventsPath, organizerRequest, OrganizerRequestError,
  type EventSummary, type OrganizerEvent, type OrganizerEventDetails
} from './organizerApi'
import './organizer.css'
import { CalendarDays, CirclePlus, List } from 'lucide-react'

type OrganizerContent = { events: EventSummary[] } | { event: OrganizerEventDetails }
type LoadResult = { status: 'loading' } | { status: 'error', error: unknown } | { status: 'ready', content: OrganizerContent }

export function OrganizerArea({ access, eventId }: { access: Access, eventId?: string }) {
  const { token, onUnauthorized } = access
  const path = eventId ? organizerEventsPath + '/' + encodeURIComponent(eventId) : organizerEventsPath
  const heading = useRef<HTMLHeadingElement>(null)
  const [result, setResult] = useState<LoadResult>({ status: 'loading' })
  const [reload, setReload] = useState(0)
  const content = result.status === 'ready' ? result.content : undefined
  const event = content && 'event' in content ? content.event : undefined

  useEffect(() => { heading.current?.focus() }, [])

  useEffect(() => {
    const request = new AbortController()
    const { signal } = request
    setResult({ status: 'loading' })

    async function load() {
      try {
        const content = eventId
          ? { event: await organizerRequest<OrganizerEventDetails>(path, token, signal) }
          : { events: await organizerRequest<EventSummary[]>(path, token, signal) }
        if (!signal.aborted) setResult({ status: 'ready', content })
      } catch (error) {
        if (signal.aborted) return
        if (error instanceof OrganizerRequestError && error.status === 401) onUnauthorized()
        else setResult({ status: 'error', error })
      }
    }

    void load()
    return () => request.abort()
  }, [eventId, onUnauthorized, path, reload, token])

  function onSaved(event: OrganizerEvent) {
    setResult(current => {
      if (current.status !== 'ready') return current
      const content = 'event' in current.content
        ? { event: { ...current.content.event, ...event } }
        : { events: [event, ...current.content.events] }
      return { status: 'ready', content }
    })
  }

  const failureStatus = result.status === 'error' && result.error instanceof OrganizerRequestError
    ? result.error.status : undefined
  const blocked = failureStatus === 403 || failureStatus === 404
  const accessError = failureStatus === 403 ? 'Tài khoản này chưa có quyền tổ chức sự kiện.' : 'Không tìm thấy sự kiện này.'

  return <section className="organizer">
    {eventId && <a className="catalog-back" href={organizerEventsHref}>Quay lại sự kiện của tôi</a>}
    <h1 ref={heading} tabIndex={-1}>{event?.name ?? (eventId ? 'Chi tiết sự kiện' : 'Sự kiện của tôi')}</h1>
    {result.status === 'loading' && <p role="status">Đang tải sự kiện…</p>}
    {result.status === 'error' && <>
      <p role="alert">{blocked ? accessError : 'Không thể tải sự kiện.'}</p>
      {!blocked && <button className="secondary" onClick={() => setReload(value => value + 1)}>Thử lại</button>}
    </>}
    {content && 'events' in content && <div className="organizer-workspace">
      <div className="organizer-panel">
        <h2><List />Danh sách sự kiện</h2>
        {content.events.length === 0 ? <p>Bạn chưa có sự kiện nào.</p>
          : <ul className="organizer-events">
            {content.events.map(item => <li key={item.id}>
              <a className="route-link" href={organizerEventHref(item.id)}>
                <CalendarDays size={19} />{item.name}
              </a>
              <span data-state={item.state}>{item.state === 'DRAFT' ? 'Bản nháp' : 'Đã xuất bản'}</span>
            </li>)}
          </ul>}
      </div>
      <div className="organizer-panel">
        <h2><CirclePlus />Tạo sự kiện</h2>
        <EventForm access={access} path={path} onSaved={onSaved} />
      </div>
    </div>}
    {event && <EventEditor access={access} path={path} event={event} onSaved={onSaved} />}
  </section>
}
