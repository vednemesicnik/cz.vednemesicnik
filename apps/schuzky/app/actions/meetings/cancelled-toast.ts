import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { Meeting } from '../../data/meetings.server.ts'
import { CANCEL_TEXT, cancellationsSentText } from './cancel-text.ts'
import { toldDetail } from './guest-news-text.ts'
import type { PageContext } from './page-context.ts'

/**
 * _Schůzka je zrušená._ to its organiser (`14t`), and who tells people of it: the app, with how
 * many e-mails left, or Google, which deleted the event, and how many guests the app wrote to
 * beside it. Nobody is named where nobody else is invited.
 */
export function flashCancelled(
  context: PageContext,
  meeting: Meeting,
  told: { by: 'app'; sent: number } | { by: 'calendar'; sent: number },
): void {
  let detail: string | undefined
  if (told.by === 'app') {
    detail = told.sent > 0 ? cancellationsSentText(told.sent) : undefined
  } else {
    detail = toldDetail(meeting.invitees.length > 1 ? CANCEL_TEXT.byCalendar : null, told.sent)
  }
  flashToast(context, { detail, message: CANCEL_TEXT.done, tone: 'neutral' })
}
