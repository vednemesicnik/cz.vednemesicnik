import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import {
  emailCard,
  emailText,
  houseEnding,
  htmlDocument,
  SENDER_NAME,
  typedParagraphs,
} from './html.server.ts'

/** The same for every attempt at ending one request, so the donor gets the e-mail once. */
export function donationEndedIdempotencyKey(requestId: string): string {
  return `zadosti-donation-ended:${requestId}`
}

/**
 * Tells the donor that the request ended without a confirmation (`11h`), with the reason word for
 * word. The request is deleted right after it, so the donor's answer goes to the mailbox the
 * confirmations are sent from.
 */
export function donationEndedEmail(details: {
  reason: string
  /** The donations' mailbox. */
  replyTo: string
  requestId: string
  to: string
  year: number
}): MailMessage {
  let { reason, replyTo, requestId, to, year } = details
  let subject = `Vaše žádost o potvrzení o daru za rok ${year}`
  let body = [
    emailText('Dobrý den,'),
    emailText(
      `vaši žádost o potvrzení o daru za rok ${year} jsme ukončili bez vystavení potvrzení.`,
    ),
    emailText('Důvod:', 'label'),
    emailCard(typedParagraphs(reason)),
    emailText(
      'Po odeslání tohoto e-mailu aplikace žádost smaže. V zálohách údaje zůstanou nejdéle 5 dní.',
    ),
    houseEnding({
      question: 'Máte dotaz? Odpovězte na tento e-mail.',
      reason:
        'Tento e-mail jsme vám poslali, protože tato adresa je uvedená jako kontaktní e-mail ve vyřízené žádosti o potvrzení o daru.',
      signOff: 'S pozdravem',
    }),
  ].join('')

  return {
    htmlBody: htmlDocument(subject, body),
    idempotencyKey: donationEndedIdempotencyKey(requestId),
    name: SENDER_NAME,
    replyTo,
    subject,
    to,
  }
}
