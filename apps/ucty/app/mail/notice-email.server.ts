import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { keepOneLetterWords } from '@vednemesicnik/ui/public/typography.ts'

import { entrySourceOrigin } from '../domain/entry-sources.ts'
import { REQUEST_KIND_LABELS, type RequestKind } from '../domain/request-form.ts'
import { stamp } from '../domain/time.ts'
import { escapeHtml, htmlDocument, PARAGRAPH_STYLE, SENDER_NAME } from './html.server.ts'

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
  id: number
  kind: RequestKind
  lastName: string
  message: string
  proposedAddress: string | null
  source: string | null
  verifiedAt: Temporal.Instant
}

/** The row of the proposed address when the name gives none, word for word as on `20m`. */
export const NO_PROPOSED_ADDRESS = 'Z tohoto jména ji navrhnout nelze.'

const TABLE_STYLE = 'margin:0 0 24px;border-collapse:collapse;font-size:15px;line-height:1.5'

const LABEL_STYLE = 'padding:4px 24px 4px 0;vertical-align:top;white-space:nowrap;opacity:0.7'

const VALUE_STYLE = 'padding:4px 0;vertical-align:top'

/* The message keeps the applicant's line breaks. */
const MESSAGE_STYLE = `${VALUE_STYLE};white-space:pre-wrap`

/* A link drawn as a button, with no colour of its own (`html.server.ts`): a border carries it. */
const BUTTON_STYLE =
  'display:inline-block;margin:0 0 24px;padding:10px 18px;border:1px solid;border-radius:8px;font-weight:600;text-decoration:none'

const SMALL_STYLE = 'margin:0;font-size:13px;line-height:1.5;opacity:0.7'

/**
 * Stable across the Mailer client's retries and across a second submit of the same code, which
 * the store reports as not new anyway; `verifiedAt` keeps it apart from a deleted request's id
 * given to the next one.
 */
export function noticeIdempotencyKey(request: Pick<NoticeRequest, 'id' | 'verifiedAt'>): string {
  return `ucty-notice:${request.id}:${stamp(request.verifiedAt)}`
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
  let subject = `Žádost o účet: ${name}`

  let rows: [string, string, string][] = [
    ['Jméno', escapeHtml(name), VALUE_STYLE],
    [
      'Kontaktní e-mail',
      `${escapeHtml(request.contactEmail)}, ${escapeHtml('ověřený kódem')}`,
      VALUE_STYLE,
    ],
    ['Účet chce jako', escapeHtml(REQUEST_KIND_LABELS[request.kind]), VALUE_STYLE],
    ['Navržená adresa', escapeHtml(request.proposedAddress ?? NO_PROPOSED_ADDRESS), VALUE_STYLE],
  ]
  if (request.source !== null) {
    rows.push(['Odkud žádost přišla', escapeHtml(entrySourceOrigin(request.source)), VALUE_STYLE])
  }
  if (request.message !== '') rows.push(['Zpráva', escapeHtml(request.message), MESSAGE_STYLE])

  let body = [
    `<p style="${PARAGRAPH_STYLE}">${escapeHtml(keepOneLetterWords(`${name} žádá o účet na doméně spolku.`))}</p>`,
    `<table role="presentation" style="${TABLE_STYLE}">`,
    ...rows.map(
      ([label, value, style]) =>
        `<tr><td style="${LABEL_STYLE}">${escapeHtml(label)}</td><td style="${style}">${value}</td></tr>`,
    ),
    '</table>',
    `<p style="margin:0"><a href="${escapeHtml(href)}" style="${BUTTON_STYLE}">Otevřít žádost</a></p>`,
    `<p style="${SMALL_STYLE}">${escapeHtml(keepOneLetterWords('Odpovědí na tento e-mail píšete žadateli.'))}</p>`,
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
