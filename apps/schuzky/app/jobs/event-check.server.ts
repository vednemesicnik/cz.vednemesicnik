import type { JobReport } from '@vednemesicnik/server-kit/jobs/scheduled-job.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import type { DateConfirmation } from '../calendar/confirm-date.server.ts'
import type { CalendarEventStore } from '../data/calendar-events.server.ts'
import type { MeetingStore } from '../data/meetings.server.ts'
import type { GuestNews } from '../mail/guest-news.server.ts'
import { countUnmanaged } from './each-meeting.server.ts'

/**
 * _Kontrola událostí_: what a visit to a meeting does, done every night for the meetings nobody
 * opened. Each confirmed meeting takes what changed of its event in the calendar, and a
 * confirmation that lost its answer is finished when its event turns out to exist. A calendar that
 * does not answer fails the run. The guests are then told what it found; an e-mail that did not
 * leave fails nothing here, since the meeting's page names its address (`14al`).
 */
export function createEventCheck({
  confirmation,
  events,
  guestNews,
  meetings,
  reportError,
}: {
  confirmation: Pick<DateConfirmation, 'keepHonest' | 'settle'>
  events: Pick<CalendarEventStore, 'toRead'>
  guestNews: Pick<GuestNews, 'tellWaiting'>
  meetings: Pick<MeetingStore, 'find'>
  reportError: ReportError
}): (at: Temporal.Instant) => Promise<JobReport> {
  return async function checkEvents(at) {
    let { confirmed, pending } = await events.toRead()
    let reporting = { failure: 'An event was not checked', reportError }

    /* Confirmed first, so a confirmation finished here is not read twice. */
    let unread = await countUnmanaged(
      confirmed,
      async (key) => {
        let meeting = await meetings.find(key, at)
        return meeting === null || (await confirmation.keepHonest(meeting, at)) !== 'silent'
      },
      reporting,
    )
    unread += await countUnmanaged(
      pending,
      async (key) => {
        let settlement = await confirmation.settle(key, at)
        return settlement.status !== 'waiting' || settlement.isCalendarAnswering
      },
      reporting,
    )
    await guestNews.tellWaiting(at)
    return { error: unread === 0 ? null : `Events not checked: ${unread}`, summary: null }
  }
}
