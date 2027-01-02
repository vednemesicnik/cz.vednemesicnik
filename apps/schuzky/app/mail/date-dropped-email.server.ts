import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import {
  accessNote,
  fullDateLine,
  invitedReason,
  label,
  list,
  noticeMessage,
  prose,
} from './notice-parts.server.ts'
import { RETENTION_LINES } from './retention-lines.ts'
import type { DateDropped } from './send-notice.server.ts'

/**
 * The confirmed date holds no more and the meeting waits for another (`14aj`). Google may have told
 * the reader that the event is cancelled, which reads as the end of the meeting.
 */
export function dateDroppedEmail(notice: DateDropped): MailMessage {
  let { date, meeting, organiser } = notice
  return noticeMessage(notice, {
    button: 'Otevřít schůzku',
    middle: [
      prose`původní termín schůzky ${meeting}, kterou organizuje ${organiser.name}, už neplatí. Schůzka ale není zrušená.`,
      label`Neplatný termín:`,
      list([fullDateLine(date)]),
      prose`Pokud vám z Kalendáře Google přišla zpráva o zrušení události, týká se jen záznamu v kalendáři. Teď nemusíte nic dělat. Pokud se potvrdí nový termín, napíšeme vám.`,
    ],
    reason: invitedReason(meeting),
    retention: RETENTION_LINES,
    subject: `Termín už neplatí: ${meeting.title}`,
    under: [accessNote(notice)],
  })
}
