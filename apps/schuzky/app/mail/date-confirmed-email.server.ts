import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import {
  accessNote,
  arrangementLines,
  invitedReason,
  label,
  list,
  noticeMessage,
  prose,
} from './notice-parts.server.ts'
import { RETENTION_LINES } from './retention-lines.ts'
import type { DateConfirmed } from './send-notice.server.ts'

/**
 * The meeting has a confirmed date (`14ah`). The sentence never says who confirmed it: the e-mail
 * may leave at night, after somebody else moved the event.
 */
export function dateConfirmedEmail(notice: DateConfirmed): MailMessage {
  let { meeting, now, organiser } = notice
  let hasWhere = now.place !== '' || now.hasMeet
  return noticeMessage(notice, {
    button: 'Otevřít schůzku',
    middle: [
      prose`schůzka ${meeting}, kterou organizuje ${organiser.name}, má potvrzený termín.`,
      hasWhere ? label`Kdy a kde se sejdeme:` : label`Kdy se sejdeme:`,
      list(arrangementLines(now, { isDateNew: true, place: 'kept' })),
      prose`Pokud vám na tutéž schůzku přijde i pozvánka z Kalendáře Google, potvrďte účast přímo v ní. Jinak můžete odpovědět na tento e-mail.`,
    ],
    reason: invitedReason(meeting),
    retention: RETENTION_LINES,
    subject: `Potvrzený termín: ${meeting.title}`,
    under: [accessNote(notice)],
  })
}
