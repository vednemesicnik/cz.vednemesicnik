import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import { type DecidedRequest, decisionIdempotencyKey } from './decision-email.server.ts'
import {
  escapeHtml,
  houseEnding,
  htmlDocument,
  LABEL_STYLE,
  paragraph,
  QUOTE_STYLE,
  SENDER_NAME,
} from './html.server.ts'

/* The same for both decisions, so the subject does not give the result away. */
const SUBJECT = 'Vaše přihláška do redakce'

/**
 * Tells whoever enrolled how it ended: accepted, in which roles (`11k`), or not, with the reason
 * word for word (`11l`). A new person, somebody who returns and somebody who stays get the same
 * one. It goes only after the decision is stored, and _Poslat znovu_ sends it with the same key.
 */
export function enrolmentDecisionEmail(details: {
  /** The newsroom's public address, where the applicant's questions are answered. */
  replyTo: string
  request: DecidedRequest
  /** The roles chosen when the enrolment was accepted; with none, the web shows nothing new. */
  roles: readonly string[]
}): MailMessage {
  let { replyTo, request, roles } = details
  let { contactEmail, decision } = request

  let accepted = [
    paragraph('přijali jsme vás do redakce Vedneměsíčníku. Těšíme se na spolupráci.'),
    ...(roles.length === 0
      ? []
      : [
          paragraph(`Role vybrané při přijetí: ${roles.join(', ')}`),
          paragraph('Do hodiny bude vaše jméno na webu u každé z těchto rolí.'),
        ]),
  ]
  let body = [
    paragraph('Dobrý den,'),
    ...(decision.kind === 'done'
      ? accepted
      : [
          paragraph('do redakce Vedneměsíčníku jsme vás nepřijali.'),
          paragraph('Důvod:', LABEL_STYLE),
          `<p style="${QUOTE_STYLE}">${escapeHtml(decision.reason)}</p>`,
          paragraph('Děkujeme za váš zájem.'),
        ]),
    houseEnding({
      question: 'Máte dotaz? Odpovězte na tento e-mail.',
      reason:
        'Tento e-mail jsme vám poslali, protože tato adresa je uvedená jako kontaktní e-mail ve vyřízené přihlášce do redakce.',
      signOff: 'S pozdravem',
    }),
  ].join('')

  return {
    htmlBody: htmlDocument(SUBJECT, body),
    idempotencyKey: decisionIdempotencyKey(request),
    name: SENDER_NAME,
    replyTo,
    subject: SUBJECT,
    to: contactEmail,
  }
}
