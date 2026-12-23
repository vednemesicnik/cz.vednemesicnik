import { emailButton } from '@vednemesicnik/server-kit/mail/body.server.ts'
import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { newsroomMailbox, personalDataMailbox } from '@vednemesicnik/server-kit/mailboxes.ts'

import { signActivityLink } from '../auth/activity-link.server.ts'
import type { ActivityAnswer } from '../domain/activity-answer.ts'
import {
  ACTIVITY_QUESTION_LINE,
  ACTIVITY_REASON_LINE,
  type ActivityEmail,
  activityEmailText,
  type Emphasized,
  NAME_LABEL,
} from '../domain/activity-email-text.ts'
import { CONFIRM_LABEL, GREETING, OTHER_ANSWER, recordKept } from '../domain/activity-text.ts'
import { routes } from '../routes.ts'
import {
  escapeHtml,
  houseEnding,
  htmlDocument,
  PARAGRAPH_STYLE,
  SENDER_NAME,
} from './association.server.ts'

export type ActivityEmailSetup = {
  /** `AUTHORIZED_DOMAIN`, with the mailboxes a person answers from. */
  domain: string
  /** `ACTIVITY_LINK_SECRET`. */
  linkSecret: string
  /** `APP_ORIGIN`, which the links lead to. */
  origin: string
}

const QUESTION_STYLE = 'margin:24px 0 8px;font-size:18px;line-height:1.4;font-weight:700'
const PAUSE_STYLE = 'margin:0 0 8px;font-size:15px;line-height:1.6'

function paragraph(text: Emphasized | string): string {
  let html =
    typeof text === 'string'
      ? escapeHtml(text)
      : `${escapeHtml(text.before)}<strong>${escapeHtml(text.strong)}</strong>${escapeHtml(text.after)}`
  return `<p style="${PARAGRAPH_STYLE}">${html}</p>`
}

/**
 * An e-mail of the activity question (`22g`–`22j`): whose it is, why it came, the question, and a
 * button for each answer, which leads to the page that takes it. The answers stand one under the
 * other on every width, since each denies the other and a finger that missed would say the opposite.
 */
export function activityEmail(
  email: ActivityEmail,
  { domain, linkSecret, origin }: ActivityEmailSetup,
): MailMessage {
  let { lead, question, step, subject, thanks } = activityEmailText(email)
  let hrefOf = (answer: ActivityAnswer) => {
    let key = signActivityLink(linkSecret, { answer, roundId: email.roundId })
    return `${origin}${routes.links.activity.show.href({ key })}`
  }
  let isDrop = email.step === 'drop'
  let kept = recordKept(email.hasRoles)
  let buttons = isDrop
    ? [emailButton(hrefOf('return'), CONFIRM_LABEL.return)]
    : [
        emailButton(hrefOf('stay'), CONFIRM_LABEL.stay),
        `<p style="${PAUSE_STYLE}">${escapeHtml(OTHER_ANSWER.stay.text)}</p>`,
        emailButton(hrefOf('leave'), OTHER_ANSWER.stay.label, 'outline'),
      ]
  let body = [
    `<p style="${PARAGRAPH_STYLE}">${NAME_LABEL} <strong>${escapeHtml(email.personName)}</strong></p>`,
    paragraph(GREETING),
    ...lead.map(paragraph),
    `<h2 style="${QUESTION_STYLE}">${escapeHtml(question)}</h2>`,
    paragraph(step),
    ...buttons,
    paragraph(thanks),
    houseEnding({
      question: ACTIVITY_QUESTION_LINE,
      reason: ACTIVITY_REASON_LINE,
      retention: isDrop ? [`${kept.before}${personalDataMailbox(domain)}.`] : [],
      signOff: 'S pozdravem',
    }),
  ].join('')

  return {
    htmlBody: htmlDocument(subject, body),
    idempotencyKey: email.noticeId,
    name: SENDER_NAME,
    replyTo: newsroomMailbox(domain),
    subject,
    to: email.to,
  }
}
