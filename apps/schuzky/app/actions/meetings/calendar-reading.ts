import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { DateConfirmation } from '../../calendar/confirm-date.server.ts'
import type { Meeting, MeetingStore } from '../../data/meetings.server.ts'
import { now } from '../../domain/time.ts'
import type { GuestNews } from '../../mail/guest-news.server.ts'
import { flashCancelled } from './cancelled-toast.ts'
import { CONFIRM_MESSAGES } from './confirm-text.ts'
import type { PageContext } from './page-context.ts'

export type ReadCalendar = ReturnType<typeof createReadCalendar>

/** What reading the calendar came to. */
export type CalendarReading = {
  /** The organiser's cancellation was finished: its delete had lost its answer (`14s`). */
  isCancelled: boolean
  /** Anything was written, so the meeting is to be found again. */
  isChanged: boolean
  /** A pending confirmation was finished. */
  isResolved: boolean
  /** The calendar did not say how the confirmed meeting's event stands. */
  isSilent: boolean
}

/**
 * Tells the organiser what the reading finished of what they had sent. Whether it finished
 * anything.
 */
export function flashFinished(
  context: PageContext,
  meeting: Meeting,
  read: CalendarReading,
): boolean {
  if (read.isCancelled) {
    /* The guests' e-mails leave in the background, so there is no count of them. */
    flashCancelled(context, meeting, { by: 'calendar', sent: 0 })
  } else if (read.isResolved) {
    flashToast(context, { message: CONFIRM_MESSAGES.confirmed, tone: 'neutral' })
  }
  return read.isCancelled || read.isResolved
}

/** The reading of the calendar that stands in front of a meeting's pages. */
export function createReadCalendar({
  confirmation,
  guestNews,
  meetings,
}: {
  confirmation: Pick<DateConfirmation, 'keepHonest' | 'resolve'>
  guestNews: Pick<GuestNews, 'tellSoon'>
  meetings: Pick<MeetingStore, 'find'>
}) {
  /**
   * What the calendar says of meeting `key` before its page is drawn for an invitee or its
   * organiser: a pending confirmation whose event exists is finished, and a confirmed meeting's
   * event read for a move, a deletion (`14e`) and the end of a cancellation (`14s`). Its guests are
   * told in the background, also of what an earlier visit or action left untold.
   */
  async function readCalendar(key: string): Promise<CalendarReading> {
    let at = now()
    let isResolved = await confirmation.resolve(key, at)
    let meeting = await meetings.find(key, at)
    let kept = meeting === null ? 'unchanged' : await confirmation.keepHonest(meeting, at)
    guestNews.tellSoon(key)
    return {
      isCancelled: kept === 'cancelled',
      isChanged: isResolved || kept === 'cancelled' || kept === 'changed',
      isResolved,
      isSilent: kept === 'silent',
    }
  }

  return readCalendar
}
