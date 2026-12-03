import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { keepOneLetterWords } from '@vednemesicnik/ui/public/typography.ts'

import type { Decision } from '../data/requests.server.ts'
import { stamp } from '../domain/time.ts'
import { escapeHtml, htmlDocument, PARAGRAPH_STYLE, SENDER_NAME } from './html.server.ts'

/**
 * The e-mail that tells the applicant how a request ended: the account created (`11c`), without
 * its address, which the app does not know (#1222), or the request declined with the reason
 * (`11d`). It goes only after the decision is stored, and
 * _Poslat znovu_ (`20p`) sends the same one with the same key.
 *
 * Its Reply-To is `ADMIN_EMAIL`, the address the administrator reads. The reason is the one free
 * text and goes in as plain text with its line breaks.
 */

/** The request a decision e-mail is about. */
export type DecidedRequest = { contactEmail: string; decision: Decision; id: number }

/* The reason, quoted: a border with no colour of its own (`html.server.ts`) sets it apart. */
const QUOTE_STYLE =
  'margin:0 0 16px;padding:12px 16px;border:1px solid rgba(128,128,128,0.4);border-radius:8px;font-size:15px;line-height:1.6;white-space:pre-line'

const LABEL_STYLE = 'margin:0 0 8px;font-size:15px;line-height:1.6'

const SMALL_STYLE = 'margin:0;font-size:13px;line-height:1.5;opacity:0.7'

const SUBJECTS = {
  declined: 'Vaše žádost o účet na doméně spolku',
  done: 'Váš účet na doméně spolku je založený',
} as const

/**
 * The same for every _Poslat znovu_ of one decision, so the applicant gets the e-mail once; the
 * decision's time keeps it apart from a deleted request's id given to the next one.
 */
export function decisionIdempotencyKey(request: Pick<DecidedRequest, 'decision' | 'id'>): string {
  return `ucty-${request.decision.kind}:${request.id}:${stamp(request.decision.at)}`
}

function paragraph(text: string, style: string = PARAGRAPH_STYLE): string {
  return `<p style="${style}">${escapeHtml(keepOneLetterWords(text))}</p>`
}

export function decisionEmail(details: {
  /** `ADMIN_EMAIL`. */
  replyTo: string
  request: DecidedRequest
}): MailMessage {
  let { replyTo, request } = details
  let { decision } = request
  let subject = SUBJECTS[decision.kind]

  let middle =
    decision.kind === 'done'
      ? [
          paragraph('založili jsme vám účet.'),
          paragraph(
            'Přihlašovací údaje hledejte v samostatném e-mailu od Googlu. Pokud vám adresa účtu chybí, odpovězte nám na tento e-mail. Při prvním přihlášení si nastavíte vlastní heslo.',
          ),
        ]
      : [
          paragraph('vaši žádost o účet jsme zamítli.'),
          paragraph('Důvod zamítnutí:', LABEL_STYLE),
          `<p style="${QUOTE_STYLE}">${escapeHtml(decision.reason)}</p>`,
        ]

  let body = [
    paragraph('Dobrý den,'),
    ...middle,
    paragraph('Pokud nám chcete napsat, odpovězte na tento e-mail.', SMALL_STYLE),
  ].join('')

  return {
    htmlBody: htmlDocument(subject, body),
    idempotencyKey: decisionIdempotencyKey(request),
    name: SENDER_NAME,
    replyTo,
    subject,
    to: request.contactEmail,
  }
}
