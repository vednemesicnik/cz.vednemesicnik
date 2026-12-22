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
 * The notice to the group that decides donation requests (`11g`), once the right code was entered.
 * One per request, never repeated.
 *
 * It names the year and nothing of the donor: the app deletes the request once it is decided, and
 * an e-mail in every member's inbox would keep what the app no longer has. It has no Reply-To, so
 * an answer does not reach the donor from somebody's own address.
 */
export function donationNoticeEmail(details: {
  /** The request's page, on the app's origin. */
  href: string
  requestId: string
  /** The kind's group. */
  to: string
  verifiedAt: Temporal.Instant
  year: number
}): MailMessage {
  let { href, requestId, to, verifiedAt, year } = details
  let subject = `Žádost o potvrzení o daru za rok ${year}`
  let body = [
    paragraph(`Na vyřízení čeká nová žádost o potvrzení o daru za rok ${year}.`),
    paragraph('Údaje dárce najdete jen v aplikaci. Vyřízením se žádost smaže.'),
    emailButton(href, 'Otevřít žádost'),
    houseEnding({
      question: 'Na tento e-mail neodpovídejte, dárce by odpověď nedostal.',
      reason: 'Upozornění posíláme na tuto adresu, když žadatel potvrdí kontaktní e-mail kódem.',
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
