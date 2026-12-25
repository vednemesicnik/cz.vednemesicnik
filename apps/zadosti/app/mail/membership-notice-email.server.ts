import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import { emailButton, houseEnding, htmlDocument, paragraph, SENDER_NAME } from './html.server.ts'
import { noticeIdempotencyKey } from './notice-email.server.ts'

/**
 * The notice to the leadership's group (`11o`), once an application for membership was sent with
 * its signed declaration. One per application, never repeated.
 *
 * It says that one waits and nothing of whose: the birth date, the address and the signature are
 * read in the app alone. It has no Reply-To, so an answer does not reach the applicant from
 * somebody's own address.
 */
export function membershipNoticeEmail(details: {
  /** The application's page, on the app's origin. */
  href: string
  requestId: string
  sentAt: Temporal.Instant
  /** The kind's group. */
  to: string
}): MailMessage {
  let { href, requestId, sentAt, to } = details
  let subject = 'Nová přihláška do spolku'
  let body = [
    paragraph('Na rozhodnutí čeká nová přihláška do spolku.'),
    paragraph('Údaje a podepsané prohlášení najdete v aplikaci.'),
    emailButton(href, 'Otevřít přihlášku'),
    houseEnding({
      question: 'Na tento e-mail neodpovídejte, žadatel by odpověď nedostal.',
      reason:
        'Upozornění posíláme na tuto adresu, když žadatel odešle přihlášku s podepsaným prohlášením.',
      signOff: 'S pozdravem',
    }),
  ].join('')

  return {
    htmlBody: htmlDocument(subject, body),
    idempotencyKey: noticeIdempotencyKey({ id: requestId, verifiedAt: sentAt }),
    name: SENDER_NAME,
    subject,
    to,
  }
}
