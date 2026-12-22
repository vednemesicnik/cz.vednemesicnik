import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { keepOneLetterWords } from '@vednemesicnik/ui/public/typography.ts'

import { noticeIdempotencyKey } from './notice-email.server.ts'
import {
  emailButton,
  escapeHtml,
  houseEnding,
  htmlDocument,
  PARAGRAPH_STYLE,
  SENDER_NAME,
} from './html.server.ts'

/**
 * The notice to the editors-in-chief's group (`11j`), once the right code was entered. One per
 * request, never repeated.
 *
 * It says that an enrolment waits and nothing of whose: the app deletes a decided one, phone
 * included, and an e-mail in every member's inbox would keep what the app no longer has. It has no
 * Reply-To, so an answer does not reach the applicant from somebody's own address.
 */
export function enrolmentNoticeEmail(details: {
  /** The request's page, on the app's origin. */
  href: string
  requestId: string
  /** The kind's group. */
  to: string
  verifiedAt: Temporal.Instant
}): MailMessage {
  let { href, requestId, to, verifiedAt } = details
  let subject = 'Nová přihláška do redakce'
  let body = [
    paragraph('Na rozhodnutí čeká nová přihláška do redakce.'),
    paragraph('Kontaktní údaje najdete v aplikaci. Před rozhodnutím se se zájemcem spojte.'),
    emailButton(href, 'Otevřít přihlášku'),
    houseEnding({
      question: 'Na tento e-mail neodpovídejte, zájemce by odpověď nedostal.',
      reason: 'Upozornění posíláme na tuto adresu, když zájemce potvrdí kontaktní e-mail kódem.',
      signOff: 'S pozdravem',
    }),
  ].join('')

  return {
    htmlBody: htmlDocument(subject, body),
    idempotencyKey: noticeIdempotencyKey({ id: requestId, verifiedAt }),
    name: SENDER_NAME,
    subject,
    to,
  }
}

function paragraph(text: string): string {
  return `<p style="${PARAGRAPH_STYLE}">${escapeHtml(keepOneLetterWords(text))}</p>`
}
