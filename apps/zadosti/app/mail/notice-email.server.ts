import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { keepOneLetterWords } from '@vednemesicnik/ui/public/typography.ts'

import { NO_PROPOSED_ADDRESS } from '../domain/address.ts'
import { entrySourceOrigin } from '../domain/entry-sources.ts'
import { ACCOUNT_ROLE_LABELS, type AccountRole } from '../domain/request-form.ts'
import { stamp } from '../domain/time.ts'
import {
  emailButton,
  emailText,
  escapeHtml,
  houseEnding,
  htmlDocument,
  SENDER_NAME,
} from './html.server.ts'

/**
 * The notice to the administrator (`11b`, `11e`), once the right code was entered and the request
 * waits. One per request, never repeated: the panel's count stands in for a reminder.
 *
 * Its Reply-To is the contact address the code proved, so an answer reaches the person who asked.
 * The message is the one free text and goes in as plain text; an optional fact without a value
 * has no row, and a missing proposed address says why it is missing (`20m`).
 */

export type NoticeRequest = {
  contactEmail: string
  firstName: string
  id: string
  role: AccountRole
  lastName: string
  message: string
  proposedAddress: string | null
  source: string | null
  verifiedAt: Temporal.Instant
}

const TABLE_STYLE = 'margin:0 0 24px;border-collapse:collapse;font-size:14px;line-height:1.5'

const LABEL_STYLE = 'width:150px;padding:3px 12px 3px 0;vertical-align:top;opacity:0.7'

/* A long address breaks anywhere, so it never makes the e-mail wider than a phone. */
const VALUE_STYLE = 'padding:3px 0;vertical-align:top;overflow-wrap:anywhere'

/* The message keeps the applicant's line breaks. */
const MESSAGE_STYLE = `${VALUE_STYLE};white-space:pre-wrap`

/**
 * Stable across the Mailer client's retries and across a second submit of the same code, which
 * the store reports as not new anyway.
 */
export function noticeIdempotencyKey(request: Pick<NoticeRequest, 'id' | 'verifiedAt'>): string {
  return `zadosti-notice:${request.id}:${stamp(request.verifiedAt)}`
}

export function noticeEmail(details: {
  /** The request's page, on the app's origin. */
  href: string
  request: NoticeRequest
  /** `ADMIN_EMAIL`. */
  to: string
}): MailMessage {
  let { href, request, to } = details
  let name = `${request.firstName} ${request.lastName}`
  /* A name is only trimmed, so a forged form could carry a line break into a header. */
  let subject = `Žádost o účet: ${name.replace(/\p{Cc}+/gu, ' ')}`

  let rows: [string, string, string][] = [
    ['Jméno', escapeHtml(name), VALUE_STYLE],
    [
      'Kontaktní e-mail',
      `${escapeHtml(request.contactEmail)}, ${escapeHtml('ověřený kódem')}`,
      VALUE_STYLE,
    ],
    ['Účet chce jako', escapeHtml(ACCOUNT_ROLE_LABELS[request.role]), VALUE_STYLE],
    [
      'Navržená adresa',
      escapeHtml(request.proposedAddress ?? keepOneLetterWords(NO_PROPOSED_ADDRESS)),
      VALUE_STYLE,
    ],
  ]
  let origin = entrySourceOrigin(request.source)
  if (origin !== null) rows.push(['Odkud žádost přišla', escapeHtml(origin), VALUE_STYLE])
  if (request.message !== '') rows.push(['Zpráva', escapeHtml(request.message), MESSAGE_STYLE])

  let body = [
    emailText(`${name} žádá o účet na doméně spolku.`),
    `<table role="presentation" style="${TABLE_STYLE}">`,
    ...rows.map(
      ([label, value, style]) =>
        `<tr><td style="${LABEL_STYLE}">${escapeHtml(label)}</td><td style="${style}">${value}</td></tr>`,
    ),
    '</table>',
    emailButton(href, 'Otevřít žádost', { isLast: true }),
    houseEnding({
      question: 'Odpovědí na tento e-mail píšete žadateli.',
      reason: 'Upozornění posíláme na tuto adresu, když žadatel potvrdí kontaktní e-mail kódem.',
      signOff: 'S pozdravem',
    }),
  ].join('')

  return {
    htmlBody: htmlDocument(subject, body),
    idempotencyKey: noticeIdempotencyKey(request),
    name: SENDER_NAME,
    replyTo: request.contactEmail,
    subject,
    to,
  }
}
