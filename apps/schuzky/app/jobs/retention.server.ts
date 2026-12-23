import type { JobReport } from '@vednemesicnik/server-kit/jobs/scheduled-job.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import type { Database } from 'remix/data-table'

import type { Calendar, EventReference } from '../calendar/calendar.server.ts'
import type { MeetingQueue } from '../calendar/meeting-queue.server.ts'
import { deleteExpired, deleteExpiredMeeting, expiredEvents } from '../data/retention.server.ts'
import { isOnDomainOf, normalizeAddress } from '../domain/public/invitees.ts'
import { countUnmanaged } from './each-meeting.server.ts'

/**
 * _Mazání po 12 měsících_: a past meeting's event stays in the calendar as the association's record,
 * and loses its guests from outside the domain and its description first, without an e-mail to
 * anybody (log 0155); the meeting goes second, so no guest's address stays there after the
 * meeting. A cancelled meeting's event, if one is left, is deleted. A calendar that does not answer,
 * an event changed under the patch, a refused write and a lost answer keep the meeting for the next
 * night and fail the run. Then `deleteExpired` deletes the rest in one transaction.
 */
export function createRetention({
  calendar,
  database,
  domain,
  queue,
  reportError,
}: {
  calendar: Pick<Calendar, 'delete' | 'read' | 'strip'>
  database: Database
  /** Whose addresses stay on a past meeting's event. */
  domain: string
  queue: MeetingQueue
  reportError: ReportError
}): (at: Temporal.Instant) => Promise<JobReport> {
  let isOnDomain = (email: string) => isOnDomainOf(normalizeAddress(email), domain)

  /** Whether the event is fit to outlive its meeting: stripped, with nothing to strip, or gone. */
  async function stripEvent(reference: EventReference): Promise<boolean> {
    let { status } = await calendar.strip(reference, isOnDomain)
    return status === 'stripped' || status === 'bare' || status === 'gone'
  }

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
          let { isCancelled, reference } = due.get(key)!
          let isEventDone = isCancelled ? await deleteEvent(reference) : await stripEvent(reference)
          if (!isEventDone) return false
          await deleteExpiredMeeting(database, { at, eventId: reference.eventId, key })
          return true
        }),
      { failure: 'A meeting was not deleted', reportError },
    )
    await deleteExpired(database, at)
    return { error: left === 0 ? null : `Meetings not deleted: ${left}`, summary: null }
  }
}
