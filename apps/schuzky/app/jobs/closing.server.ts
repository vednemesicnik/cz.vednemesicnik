import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import type { DateConfirmation } from '../calendar/confirm-date.server.ts'
import type { MeetingQueue } from '../calendar/meeting-queue.server.ts'
import type { MeetingClosingStore } from '../data/meeting-closing.server.ts'
import type { MeetingStore } from '../data/meetings.server.ts'
import { countUnmanaged } from './each-meeting.server.ts'
import type { JobReport } from './job-work.server.ts'

/**
 * _Uzavírání a rušení schůzek_: a confirmed meeting moves to _Proběhlo_ after its event, one
 * without a date to _Zrušeno_ 14 days after the last proposed one. The calendar is read first and
 * the store decides on what it holds then, so an event moved to a later day keeps its meeting
 * open. A meeting the calendar says nothing of waits for the next night and fails the run.
 */
export function createClosing({
  closing,
  confirmation,
  meetings,
  queue,
  reportError,
}: {
  closing: MeetingClosingStore
  confirmation: Pick<DateConfirmation, 'keepHonest' | 'settle'>
  meetings: Pick<MeetingStore, 'find'>
  queue: MeetingQueue
  reportError: ReportError
}): (at: Temporal.Instant) => Promise<JobReport> {
  /** Closes the meeting unless its event moved on; `false` when the calendar was silent. */
  async function closePast(key: string, at: Temporal.Instant): Promise<boolean> {
    let meeting = await meetings.find(key, at)
    if (meeting === null) return true
    if ((await confirmation.keepHonest(meeting, at)) === 'silent') return false
    await closing.closePast({ at, key })
    return true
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
    return { error: left === 0 ? null : `Meetings not closed: ${left}`, summary: null }
  }
}
