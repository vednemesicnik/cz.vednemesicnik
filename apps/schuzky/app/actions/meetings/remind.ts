import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import type { MeetingStore } from '../../data/meetings.server.ts'
import { now, pragueDate } from '../../domain/time.ts'
import { RequestStart } from '../../middleware/request-start.server.ts'
import { routes } from '../../routes.ts'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import type { EmailSending } from '../../mail/email-sending.ts'
import type { MeetingAccess } from './meeting-access.tsx'
import { noticeKey } from '../../mail/notice-key.ts'
import { noticeMeetingOf } from '../../mail/notice-meeting.ts'
import {
  partlyRemindedMessage,
  REMIND_MESSAGES,
  remindedAtSentence,
  remindedMessage,
  reminderCapSentence,
} from './reminder-text.ts'

/** _Připomenout_ (`14a`, `14j`): a reminder to everybody without a vote but the organiser. */
export function createRemindAction({
  deliver,
  meetings,
  organisedAt,
}: {
  deliver: EmailSending['deliver']
  meetings: Pick<MeetingStore, 'remind'>
  organisedAt: MeetingAccess['organisedAt']
}) {
  return createAction(routes.meetings.remind, {
    async handler(context) {
      let found = await organisedAt(context, context.params.key)
      if (found instanceof Response) return found
      let { meeting, organiserName } = found
      let back = redirect(routes.meetings.show.href({ key: meeting.key }), 303)
      let result = await meetings.remind({ at: now(), key: meeting.key })
      switch (result.status) {
        case 'nobody':
          flashToast(context, { message: REMIND_MESSAGES.nobody, tone: 'neutral' })
          return back
        case 'not-voting':
          flashToast(context, { message: REMIND_MESSAGES.notVoting, tone: 'error' })
          return back
        case 'notice-cap':
          flashToast(context, {
            message: reminderCapSentence(
              result.recipients,
              result.remaining,
              meeting.deadline,
              pragueDate(now()),
            ),
            tone: 'error',
          })
          return back
        case 'too-soon':
          flashToast(context, {
            message: remindedAtSentence(result.lastAt, meeting.deadline, true),
            tone: 'error',
          })
          return back
        case 'written':
          break
      }

      let organiser = { email: meeting.organiser, name: organiserName }
      let carried = noticeMeetingOf(meeting, now())
      let { failed, sent } = await deliver(
        meeting.key,
        'Reminder',
        result.reminders,
        (reminder, link) => ({
          idempotencyKey: noticeKey(meeting.key, 'reminder', reminder.noticeId),
          isGuest: reminder.isGuest,
          kind: 'reminder',
          link,
          meeting: carried,
          organiser,
          to: reminder.email,
        }),
        context.get(RequestStart),
      )
      flashToast(
        context,
        failed.length > 0
          ? { message: partlyRemindedMessage(sent, failed.length), tone: 'error' }
          : { message: remindedMessage(sent), tone: 'neutral' },
      )
      return back
    },
  })
}
