import type { JobWork as WorkOfJobs } from '@vednemesicnik/server-kit/jobs/scheduled-job.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import type { Database } from 'remix/data-table'

import type { Calendar } from '../calendar/calendar.server.ts'
import { type ConfirmingCalendar, createDateConfirmation } from '../calendar/confirm-date.server.ts'
import type { MeetingQueue } from '../calendar/meeting-queue.server.ts'
import { createCalendarEventStore } from '../data/calendar-events.server.ts'
import { createEventDeleteStore } from '../data/event-delete.server.ts'
import { createMeetingClosingStore } from '../data/meeting-closing.server.ts'
import { createMeetingStore } from '../data/meetings.server.ts'
import type { GuestNews } from '../mail/guest-news.server.ts'
import type { SendNotice } from '../mail/send-notice.server.ts'
import { createClosing } from './closing.server.ts'
import { createEventCheck } from './event-check.server.ts'
import type { JobKey } from './jobs.ts'
import { sweepLimits } from './limit-sweep.server.ts'
import { createReminders } from './reminders.server.ts'
import { createRetention } from './retention.server.ts'
import { sweepSessions } from './session-sweep.server.ts'

/** What each of Schůzky's jobs does in one run. */
export type JobWork = WorkOfJobs<JobKey>

export function createJobWork({
  associationCalendar,
  calendar,
  database,
  domain,
  guestNews,
  meetingQueue,
  origin,
  reportError,
  sendNotice,
}: {
  associationCalendar: ConfirmingCalendar
  calendar: Calendar
  database: Database
  /** `AUTHORIZED_DOMAIN`, whose members stay on a past meeting's event. */
  domain: string
  /** The app's e-mails to guests about a confirmed meeting, which the pages send by too. */
  guestNews: GuestNews
  /** The one the organisers' changes of an event wait in. */
  meetingQueue: MeetingQueue
  /** Where the app is reached, which every link in an e-mail starts with. */
  origin: string
  reportError: ReportError
  sendNotice: SendNotice
}): JobWork {
  let events = createCalendarEventStore(database)
  let meetings = createMeetingStore(database)
  let confirmation = createDateConfirmation({
    associationCalendar,
    calendar,
    eventDeletes: createEventDeleteStore(database),
    events,
    meetings,
    origin,
  })
  return {
    closing: createClosing({
      closing: createMeetingClosingStore(database),
      confirmation,
      guestNews,
      meetings,
      queue: meetingQueue,
      reportError,
    }),
    'event-check': createEventCheck({ confirmation, events, guestNews, meetings, reportError }),
    'limit-sweep': async (at) => {
      await sweepLimits(database, at)
      return undefined
    },
    reminders: createReminders({ database, origin, reportError, sendNotice }),
    retention: createRetention({ calendar, database, domain, queue: meetingQueue, reportError }),
    'session-sweep': async (at) => {
      await sweepSessions(database, at)
      return undefined
    },
  }
}
