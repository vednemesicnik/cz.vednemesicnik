import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import type { ArrangementChange } from '../domain/guest-news.ts'
import {
  accessNote,
  arrangementLines,
  fullDateLine,
  invitedReason,
  label,
  list,
  noticeMessage,
  prose,
} from './notice-parts.server.ts'
import { RETENTION_LINES } from './retention-lines.ts'
import type { MeetingChanged } from './send-notice.server.ts'

/** What the subject starts with, before the meeting's title. */
function subjectOf({ isDateNew, place }: ArrangementChange): string {
  if (!isDateNew) return place === 'dropped' ? 'Místo už neplatí' : 'Nové místo schůzky'
  switch (place) {
    case 'dropped':
      return 'Nový termín, místo už neplatí'
    case 'kept':
      return 'Nový termín schůzky'
    case 'new':
      return 'Nový termín a místo'
  }
}

/** The first sentence; who made the change is not known, nor said. */
function opening({ change, meeting, organiser }: MeetingChanged): string {
  let { isDateNew, place } = change
  let { name } = organiser
  if (!isDateNew) {
    return place === 'dropped'
      ? prose`pro schůzku ${meeting}, kterou organizuje ${name}, už původní místo neplatí.`
      : prose`schůzka ${meeting}, kterou organizuje ${name}, má nové místo.`
  }
  switch (place) {
    case 'dropped':
      return prose`schůzka ${meeting}, kterou organizuje ${name}, má nový termín. Původní místo už neplatí.`
    case 'kept':
      return prose`schůzka ${meeting}, kterou organizuje ${name}, má nový termín.`
    case 'new':
      return prose`schůzka ${meeting}, kterou organizuje ${name}, má nový termín i nové místo.`
  }
}

/** A confirmed meeting has another date or place than its reader knows (`14ai`). */
export function meetingChangedEmail(notice: MeetingChanged): MailMessage {
  let { before, change, meeting, now } = notice
  let gone = [
    ...(change.isDateNew ? [fullDateLine(before)] : []),
    ...(change.place !== 'kept' && before.place !== '' ? [before.place] : []),
  ]
  return noticeMessage(notice, {
    button: 'Otevřít schůzku',
    middle: [
      opening(notice),
      label`Teď platí:`,
      list(arrangementLines(now, change)),
      ...(gone.length > 0 ? [label`Už neplatí:`, list(gone)] : []),
      prose`O téže změně vám může napsat i Kalendář Google.`,
    ],
    reason: invitedReason(meeting),
    retention: RETENTION_LINES,
    subject: `${subjectOf(change)}: ${meeting.title}`,
    under: [accessNote(notice)],
  })
}
