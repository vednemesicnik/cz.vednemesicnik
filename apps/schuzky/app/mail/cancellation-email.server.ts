import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import {
  accessNote,
  dateLine,
  invitedReason,
  label,
  list,
  noticeMessage,
  prose,
} from './notice-parts.server.ts'
import { CANCELLED_RETENTION_LINES } from './retention-lines.ts'
import type { Cancellation } from './send-notice.server.ts'

/** The meeting is cancelled (`14u`); once every date has begun there is none to free. */
export function cancellationEmail(notice: Cancellation): MailMessage {
  let { dates, isGuest, meeting, organiser } = notice
  return noticeMessage(notice, {
    button: 'Otevřít schůzku',
    middle: [
      prose`${organiser.name} ruší schůzku ${meeting}. Schůzka se nekoná a nemusíte nic dělat.`,
      ...(dates.length > 0
        ? [
            label`${dates.length === 1 ? 'Zrušený termín:' : 'Zrušené termíny:'}`,
            list(dates.map(dateLine)),
            prose`Časy jsou pražské.`,
          ]
        : []),
    ],
    reason: invitedReason(meeting),
    retention: isGuest ? CANCELLED_RETENTION_LINES : undefined,
    subject: `Zrušeno: ${meeting.title}`,
    under: [accessNote(notice)],
  })
}
