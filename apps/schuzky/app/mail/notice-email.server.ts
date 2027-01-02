import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import { cancellationEmail } from './cancellation-email.server.ts'
import { dateConfirmedEmail } from './date-confirmed-email.server.ts'
import { dateDroppedEmail } from './date-dropped-email.server.ts'
import { datesChangedEmail } from './dates-changed-email.server.ts'
import { invitationEmail, reminderEmail } from './invitation-email.server.ts'
import { linkAgainEmail } from './link-again-email.server.ts'
import { meetingChangedEmail } from './meeting-changed-email.server.ts'
import { cancellationWarningEmail, pickDateEmail } from './organiser-email.server.ts'
import type { Notice } from './send-notice.server.ts'
import { voteConfirmationEmail } from './vote-confirmation-email.server.ts'

/** The e-mail a notice is sent as. */
export function noticeEmail(notice: Notice): MailMessage {
  switch (notice.kind) {
    case 'cancellation':
      return cancellationEmail(notice)
    case 'cancellation-warning':
      return cancellationWarningEmail(notice)
    case 'date-confirmed':
      return dateConfirmedEmail(notice)
    case 'date-dropped':
      return dateDroppedEmail(notice)
    case 'dates-changed':
      return datesChangedEmail(notice)
    case 'invitation':
      return invitationEmail(notice)
    case 'link-again':
      return linkAgainEmail(notice)
    case 'meeting-changed':
      return meetingChangedEmail(notice)
    case 'pick-date':
      return pickDateEmail(notice)
    case 'reminder':
      return reminderEmail(notice)
    case 'vote-confirmation':
      return voteConfirmationEmail(notice)
  }
}
