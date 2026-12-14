import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import { accessNote, invitedReason, noticeMessage, prose } from './notice-parts.server.ts'
import { RETENTION_LINE } from './retention-line.ts'
import type { LinkAgain } from './send-notice.server.ts'

/**
 * A guest's new link after _Poslat odkaz znovu_. It goes out in every state the link opens, from
 * voting to a cancelled meeting, so it asks for no vote and names no date.
 */
export function linkAgainEmail(notice: LinkAgain): MailMessage {
  let { meeting, organiser } = notice
  return noticeMessage(notice, {
    button: 'Otevřít schůzku',
    middle: [
      prose`posíláme vám nový odkaz na schůzku ${meeting}, kterou organizuje ${organiser.name}. Předchozí odkaz už neplatí.`,
    ],
    reason: invitedReason(meeting),
    retention: RETENTION_LINE,
    subject: `Nový odkaz na schůzku: ${meeting.title}`,
    under: [accessNote(notice)],
  })
}
