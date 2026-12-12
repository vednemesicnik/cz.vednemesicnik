import type { DateConfirmation } from '../../calendar/confirm-date.server.ts'
import type { MeetingStore } from '../../data/meetings.server.ts'
import { now } from '../../domain/time.ts'

export type ReadCalendar = ReturnType<typeof createReadCalendar>

/** The reading of the calendar that stands in front of a meeting's pages. */
export function createReadCalendar({
  confirmation,
  meetings,
}: {
  confirmation: Pick<DateConfirmation, 'keepHonest' | 'resolve'>
  meetings: Pick<MeetingStore, 'find'>
}) {
  /**
   * What the calendar says of meeting `key` before its page is drawn for an invitee or its
   * organiser: a pending confirmation whose event exists is finished, and a confirmed meeting's
   * event read for a move or a deletion (`14e`). Whether a pending confirmation was finished, and
   * whether anything was written.
   */
  async function readCalendar(key: string): Promise<{ isChanged: boolean; isResolved: boolean }> {
    let at = now()
    let isResolved = await confirmation.resolve(key, at)
    let meeting = await meetings.find(key, at)
    let isTaken = meeting !== null && (await confirmation.keepHonest(meeting, at))
    return { isChanged: isResolved || isTaken, isResolved }
  }

  return readCalendar
}
