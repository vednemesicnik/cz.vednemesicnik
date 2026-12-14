import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { calendarDay, forDay } from '../domain/time.ts'
import { accessNote, dateLine, label, list, noticeMessage, prose } from './notice-parts.server.ts'
import type { CancellationWarning, NoticeMeeting, PickDate } from './send-notice.server.ts'

/*
 * The two e-mails to the organiser, who reads them and whom nobody has to name: no Reply-To and
 * no line about answering.
 */

function organiserReason(meeting: NoticeMeeting): string {
  return tied`Tento e-mail dostáváte, protože organizujete schůzku ${meeting.title}.`
}

/** Voting ended and the organiser is to choose a date. */
export function pickDateEmail(notice: PickDate): MailMessage {
  let { dates, meeting, to } = notice
  let deadline = calendarDay(Temporal.PlainDate.from(meeting.deadline))
  return noticeMessage(notice, {
    button: 'Vybrat termín',
    middle: [
      prose`hlasování o termínu schůzky ${meeting} skončilo ${deadline}. Vyberte termín a potvrďte ho.`,
      label`${dates.length === 1 ? 'Nadcházející termín:' : 'Nadcházející termíny:'}`,
      list(dates.map(dateLine)),
      prose`Časy jsou pražské.`,
    ],
    reason: organiserReason(meeting),
    subject: `Vyberte termín: ${meeting.title}`,
    under: [accessNote({ isGuest: false, to })],
  })
}

/** The app cancels the meeting the next night. */
export function cancellationWarningEmail(notice: CancellationWarning): MailMessage {
  let { cancelsOn, meeting, to } = notice
  return noticeMessage(notice, {
    button: 'Otevřít schůzku',
    middle: [
      prose`všechny navržené termíny schůzky ${meeting} už uplynuly a žádný není potvrzený. Automatické zrušení schůzky je naplánované na ${forDay(Temporal.PlainDate.from(cancelsOn))}. Nemusíte nic dělat.`,
      prose`Při automatickém zrušení pozvaní e-mail nedostanou. Schůzku i s hlasy pak ještě 12 měsíců najdete v části „Proběhlé a zrušené“.`,
    ],
    reason: organiserReason(meeting),
    subject: `Plánované zrušení schůzky: ${meeting.title}`,
    under: [accessNote({ isGuest: false, to })],
  })
}
