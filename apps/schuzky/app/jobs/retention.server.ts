import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import type { Database } from 'remix/data-table'

import type { Calendar, EventReference } from '../calendar/calendar.server.ts'
import type { MeetingQueue } from '../calendar/meeting-queue.server.ts'
import { deleteExpired, deleteExpiredMeeting, expiredEvents } from '../data/retention.server.ts'
import { countUnmanaged } from './each-meeting.server.ts'
import type { JobReport } from './job-work.server.ts'

/**
 * _Mazání po 12 měsících_: a meeting's event goes from the calendar first, without an e-mail to the
 * guests, and the meeting second, so no guest's address stays there after the meeting. A calendar
 * that does not answer, a refused delete and a lost answer keep the meeting for the next night and
 * fail the run. Then `deleteExpired` deletes the rest in one transaction.
 */
export function createRetention({
  calendar,
  database,
  queue,
  reportError,
}: {
  calendar: Pick<Calendar, 'delete' | 'read'>
  database: Database
  queue: MeetingQueue
  reportError: ReportError
}): (at: Temporal.Instant) => Promise<JobReport> {
  /**
   * Deletes the event without telling the guests. Whether the calendar says it is gone, after a
   * read when the delete was answered as unavailable.
   */
  async function deleteEvent(reference: EventReference): Promise<boolean> {
    let deleted = await calendar.delete(reference, { areGuestsTold: false })
    if (deleted.status !== 'failed') return deleted.status !== 'lost'
    if (deleted.reason === 'refused') return false
    /* A 404 is a lost calendar as often as a missing event: the calendar tells which. */
    let read = await calendar.read(reference, null)
    return read.status === 'deleted' || read.status === 'missing'
  }

  return async function deleteDue(at) {
    let due = new Map((await expiredEvents(database, at)).map((event) => [event.key, event]))
    let left = await countUnmanaged(
      [...due.keys()],
      (key) =>
        queue(key, async () => {
          let { reference } = due.get(key)!
          if (!(await deleteEvent(reference))) return false
          await deleteExpiredMeeting(database, { at, eventId: reference.eventId, key })
          return true
        }),
      { failure: 'A meeting was not deleted', reportError },
    )
    await deleteExpired(database, at)
    return { error: left === 0 ? null : `Meetings not deleted: ${left}`, summary: null }
  }
}
