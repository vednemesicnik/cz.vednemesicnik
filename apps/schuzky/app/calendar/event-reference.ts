import type { EventCalendar } from '../data/calendar-events.server.ts'
import type { EventReference } from './calendar.server.ts'

/** Where Google has an event, or an attempt whose answer was lost: in the calendar it was sent to. */
export function referenceTo(event: { calendar: EventCalendar; eventId: string }): EventReference {
  return { calendarId: event.calendar.id, eventId: event.eventId }
}
