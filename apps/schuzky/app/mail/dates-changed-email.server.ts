import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { keepOneLetterWords } from '@vednemesicnik/ui/public/typography.ts'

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
  voteDateLine,
} from './notice-parts.server.ts'
import { RETENTION_LINES } from './retention-lines.ts'
import type { DatesChanged } from './send-notice.server.ts'

const CHOICES = { maybe: 'Když to bude nutné', no: 'Nemůžu', yes: 'Můžu' } as const

/**
 * The proposed dates changed (`14h`). A list without a date is left out with its label, and every
 * sentence under the lists stands only where it holds for this reader.
 */
export function datesChangedEmail(notice: DatesChanged): MailMessage {
  let { added, isGuest, keepsVote, meeting, organiser, removed } = notice
  let lines = {
    added: added.map((start) => voteDateLine(dateOf(meeting, start))),
    removed: removed.map(({ start, vote }) => {
      let line = dateLine(dateOf(meeting, start))
      return vote === null ? line : `${line} · hlasovali jste ${CHOICES[vote]}`
    }),
  }
  let deadline = untilDay(Temporal.PlainDate.from(meeting.deadline))
  let sentences = [
    ...(keepsVote ? ['Váš hlas u ostatních termínů zůstává, jak jste ho poslali.'] : []),
    ...(added.length > 0
      ? [
          `Doplňte prosím hlas u ${added.length === 1 ? 'nového termínu' : 'nových termínů'} do ${deadline}.`,
        ]
      : []),
  ]

  return noticeMessage(notice, {
    button: added.length > 0 ? 'Doplnit hlas' : 'Otevřít schůzku',
    middle: [
      prose`${organiser.name} mění navržené termíny schůzky ${meeting}.`,
      ...(added.length > 0
        ? [label`${added.length === 1 ? 'Nový termín:' : 'Nové termíny:'}`, list(lines.added)]
        : []),
      ...(removed.length > 0
        ? [
            label`${removed.length === 1 ? 'Odebraný termín:' : 'Odebrané termíny:'}`,
            list(lines.removed),
          ]
        : []),
      ...(sentences.length > 0 ? [prose`${keepOneLetterWords(sentences.join(' '))}`] : []),
    ],
    reason: invitedReason(meeting),
    retention: isGuest ? RETENTION_LINES : undefined,
    subject: `Změna termínů: ${meeting.title}`,
    under: [accessNote(notice)],
  })
}
