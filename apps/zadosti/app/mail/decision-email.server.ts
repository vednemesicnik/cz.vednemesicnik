import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { keepOneLetterWords } from '@vednemesicnik/ui/public/typography.ts'

import type { Decision } from '../data/requests.server.ts'
import { stamp } from '../domain/time.ts'
import {
  escapeHtml,
  houseEnding,
  htmlDocument,
  PARAGRAPH_STYLE,
  SENDER_NAME,
} from './html.server.ts'

/**
 * The e-mail that tells the applicant how a request ended: the account created (`11c`), without
 * its address, which the app does not know (#1222), or the request declined with the reason
 * (`11d`). It goes only after the decision is stored, and _Poslat znovu_ (`20p`) sends the same
 * one with the same key.
 *
 * Its Reply-To is `ADMIN_EMAIL`, the address the administrator reads. The reason is the one free
 * text and goes in as plain text with its line breaks.
 */

/** The request a decision e-mail is about, named by its `rowid` (`decisionIdempotencyKey`). */
export type DecidedRequest = { contactEmail: string; decision: Decision; rowid: number }

/* The reason, quoted on a ground of its own with its own text colour (`html.server.ts`). */
const QUOTE_STYLE =
  'margin:0 0 16px;padding:12px 16px;border-radius:8px;background:#f4f6f8;color:#121418;font-size:15px;line-height:1.55;white-space:pre-line'

const LABEL_STYLE = 'margin:0 0 8px;font-size:15px;line-height:1.6'

/* Both decisions go to the address the code proved, and say why (`11c`, `11d`). */
const DECISION_REASON =
  'Tento e-mail jsme vám poslali, protože tato adresa je uvedená jako kontaktní e-mail ve vyřízené žádosti o účet.'

const SUBJECTS = {
  declined: 'Vaše žádost o účet na doméně spolku',
  done: 'Váš účet na doméně spolku je založený',
} as const

/**
 * The same for every _Poslat znovu_ of one decision, so the applicant gets the e-mail once. It
 * names the request by its `rowid`, not its CUID: `20261221120000_cuid_row_ids` kept each row's
 * old number as its `rowid`, so a decision whose e-mail went before that migration, its answer
 * lost, keeps the key it went with. A later rebuild of `requests` copies `rowid` too. The
 * decision's time keeps the key apart from a deleted request's `rowid`, which SQLite gives to the
 * next one.
 */
export function decisionIdempotencyKey(
  request: Pick<DecidedRequest, 'decision' | 'rowid'>,
): string {
  return `zadosti-${request.decision.kind}:${request.rowid}:${stamp(request.decision.at)}`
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

  /* `11c` already asks for an answer in its body, where the address may be missing. */
  let body = [
    paragraph('Dobrý den,'),
    ...middle,
    houseEnding({
      question: decision.kind === 'declined' ? 'Máte dotaz? Odpovězte na tento e-mail.' : undefined,
      reason: DECISION_REASON,
      signOff: 'S pozdravem',
    }),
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
