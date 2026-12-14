import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import { untilDay } from '../domain/time.ts'
import {
  accessNote,
  dateLine,
  dateOf,
  invitedReason,
  label,
  list,
  noticeMessage,
  prose,
} from './notice-parts.server.ts'
import { RETENTION_LINES } from './retention-lines.ts'
import type { Invitation, NoticeMeeting, Reminder } from './send-notice.server.ts'

/** The dates to vote about and until when, as the invitation and the reminder end. */
function datesToVote(meeting: NoticeMeeting): string[] {
  return [
    list(meeting.slots.map((start) => dateLine(dateOf(meeting, start)))),
    prose`Hlasovat můžete do ${untilDay(Temporal.PlainDate.from(meeting.deadline))}. Časy jsou pražské.`,
  ]
}

/** The invitation to vote (`10b`); a guest's says who may ask for an account. */
export function invitationEmail(notice: Invitation): MailMessage {
  let { isGuest, meeting, organiser } = notice
  return noticeMessage(notice, {
    button: 'Hlasovat o termínech',
    middle: [
      prose`${organiser.name} hledá termín schůzky ${meeting} a zve vás. Navrhuje:`,
      ...datesToVote(meeting),
    ],
    reason: invitedReason(meeting),
    retention: isGuest ? RETENTION_LINES : undefined,
    subject: `Kdy můžete? ${meeting.title}`,
    under: [
      accessNote(notice),
      ...(isGuest
        ? [
            prose`Členové spolku a šéfredaktoři mohou po otevření osobního odkazu požádat o účet @vednemesicnik.cz. Schůzky, na které vás pozvou na adresu účtu, uvidíte v jednom přehledu.`,
          ]
        : []),
    ],
  })
}

/** The reminder to somebody who has not voted, sent by the organiser or the day before the end. */
export function reminderEmail(notice: Reminder): MailMessage {
  let { isGuest, meeting, organiser } = notice
  return noticeMessage(notice, {
    button: 'Hlasovat o termínech',
    middle: [
      prose`${organiser.name} hledá termín schůzky ${meeting}. Zatím od vás nemáme hlas.`,
      label`${meeting.slots.length === 1 ? 'Navržený termín:' : 'Navržené termíny:'}`,
      ...datesToVote(meeting),
    ],
    reason: invitedReason(meeting),
    retention: isGuest ? RETENTION_LINES : undefined,
    subject: `Připomínka hlasování: ${meeting.title}`,
    under: [accessNote(notice)],
  })
}
