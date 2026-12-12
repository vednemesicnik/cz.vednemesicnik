import { redirect } from 'remix/response/redirect'

import type { DateConfirmation } from '../../calendar/confirm-date.server.ts'
import type { Meeting, MeetingStore } from '../../data/meetings.server.ts'
import { now, pragueDate } from '../../domain/time.ts'
import { lastExtensionDay } from '../../domain/voting-extension.ts'
import type { SignedInUser, signInRedirect } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { flashToast } from '../../ui/toast.server.ts'
import type { ReadCalendar } from './calendar-reading.ts'
import { CONFIRM_MESSAGES } from './confirm-text.ts'
import type { MeetingAccess } from './meeting-access.tsx'
import type { PageContext } from './page-context.ts'

/** Whether the organiser can still move the end of a voting that has ended (`14b`). */
export function canExtend(meeting: Meeting): boolean {
  return meeting.state === 'pick' && lastExtensionDay(meeting.slots, pragueDate(now())) !== null
}

export type WhileVoting = ReturnType<typeof createWhileVoting>

/** What the pages that change a meeting while it votes ask before they are drawn or saved. */
export function createWhileVoting({
  confirmation,
  meetings,
  organisedAt,
  readCalendar,
}: {
  confirmation: Pick<DateConfirmation, 'resolve'>
  meetings: Pick<MeetingStore, 'find'>
  organisedAt: MeetingAccess['organisedAt']
  readCalendar: ReadCalendar
}) {
  /**
   * The meeting for a page that changes it while it votes, once the calendar has been read; its
   * organiser is sent to the meeting when voting is over.
   */
  async function votingOrganisedAt(
    context: PageContext & Parameters<typeof signInRedirect>[0],
    key: string,
  ): Promise<{ meeting: Meeting; user: SignedInUser } | Response> {
    let found = await organisedAt(context, key)
    if (found instanceof Response) return found
    let read = await readCalendar(found.meeting.key)
    let meeting = read.isChanged ? await meetings.find(found.meeting.key, now()) : found.meeting
    if (found.viewer.kind !== 'domain' || meeting?.state !== 'voting') {
      if (read.isResolved) {
        flashToast(context, { message: CONFIRM_MESSAGES.confirmed, tone: 'neutral' })
      }
      return redirect(routes.meetings.show.href({ key: found.meeting.key }), 303)
    }
    return { meeting, user: found.viewer.user }
  }

  /**
   * The meeting a form was sent for after voting ended. A confirmation that lost its answer is
   * finished first when its event exists, so nobody is told to extend voting on a confirmed date.
   */
  async function pastVoting(meeting: Meeting, at: Temporal.Instant): Promise<Meeting> {
    if (meeting.state !== 'pick' || !(await confirmation.resolve(meeting.key, at))) return meeting
    return (await meetings.find(meeting.key, at)) ?? meeting
  }

  return { pastVoting, votingOrganisedAt }
}
