import type { JobReport } from '@vednemesicnik/server-kit/jobs/scheduled-job.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import type { DateConfirmation } from '../calendar/confirm-date.server.ts'
import type { MeetingQueue } from '../calendar/meeting-queue.server.ts'
import { ATTEMPT_SETTLES_AFTER } from '../data/calendar-events.server.ts'
import type { MeetingClosingStore } from '../data/meeting-closing.server.ts'
import type { MeetingStore } from '../data/meetings.server.ts'
import { isCancellationPending } from '../domain/cancellation.ts'
import type { GuestNews } from '../mail/guest-news.server.ts'
import { countUnmanaged } from './each-meeting.server.ts'

/**
 * _Uzavírání a rušení schůzek_: a confirmed meeting moves to _Proběhlo_ after its event, one
 * without a date to _Zrušeno_ 14 days after the last proposed one. The calendar is read first and
 * the store decides on what it holds then, so an event moved to a later day keeps its meeting
 * open. A meeting the calendar says nothing of waits for the next night and fails the run. The
 * guests are then told whatever the calendar said, as after the check of the events.
 */
export function createClosing({
  closing,
  confirmation,
  guestNews,
  meetings,
  queue,
  reportError,
}: {
  closing: MeetingClosingStore
  confirmation: Pick<DateConfirmation, 'keepHonest' | 'settle'>
  guestNews: Pick<GuestNews, 'tellWaiting'>
  meetings: Pick<MeetingStore, 'find'>
  queue: MeetingQueue
  reportError: ReportError
}): (at: Temporal.Instant) => Promise<JobReport> {
  /**
   * Whether the organiser's delete of the event is still unanswered when the calendar should know
   * by now: it answers that it does not know the event, which is no word of a delete.
   */
  async function isDeleteStuck(key: string, at: Temporal.Instant): Promise<boolean> {
    let meeting = await meetings.find(key, at)
    let attempt = meeting?.confirmedEvent?.cancelAttempt
    if (meeting === null || attempt == null || !isCancellationPending(meeting)) return false
    return Temporal.Instant.compare(attempt.sentAt.add(ATTEMPT_SETTLES_AFTER), at) <= 0
  }

  /**
   * Closes the meeting unless its event moved on; `false` when the calendar did not say what
   * became of the event.
   */
  async function closePast(key: string, at: Temporal.Instant): Promise<boolean> {
    let meeting = await meetings.find(key, at)
    if (meeting === null) return true
    if ((await confirmation.keepHonest(meeting, at)) === 'silent') return false
    if (await closing.closePast({ at, key })) return true
    return !(await isDeleteStuck(key, at))
  }

  /** Cancels the meeting unless an attempt confirmed it; `false` when the calendar was silent. */
  async function cancelAbandoned(key: string, at: Temporal.Instant): Promise<boolean> {
    let settlement = await confirmation.settle(key, at)
    if (settlement.status === 'waiting') return settlement.isCalendarAnswering
    if (settlement.status === 'clear') {
      await closing.cancelAbandoned({ at, dropping: settlement.dropping, key })
    }
    return true
  }

  return async function close(at) {
    let due = await closing.due(at)
    let reporting = { failure: 'A meeting was not closed', reportError }
    let left = await countUnmanaged(
      due.past,
      (key) => queue(key, () => closePast(key, at)),
      reporting,
    )
    left += await countUnmanaged(
      due.abandoned,
      (key) => queue(key, () => cancelAbandoned(key, at)),
      reporting,
    )
    await guestNews.tellWaiting(at)
    return { error: left === 0 ? null : `Meetings not closed: ${left}`, summary: null }
  }
}
