import { randomUUID } from 'node:crypto'

import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { keepOneLetterWords } from '@vednemesicnik/ui/public/typography.ts'

import {
  escapeHtml,
  houseEnding,
  htmlDocument,
  PARAGRAPH_STYLE,
  SENDER_NAME,
} from './html.server.ts'

/**
 * The code e-mail (`11a`), after _Pokračovat_ and after _Poslat nový kód_.
 *
 * It carries the code and the association's ending, and nothing the form carried: no name, no
 * link and no Reply-To, so that a form filled in with a stranger's address puts nothing of the
 * forger's into that inbox (security § The code); the one address in it is the logo's. The ending
 * has no line about answering: an answer goes to the sending mailbox, which the app does not
 * read. The code is in the subject too, where a phone offers it without the e-mail being opened.
 */

const CODE_STYLE =
  "margin:0 0 16px;font-family:ui-monospace,'SFMono-Regular',Menlo,Consolas,monospace;font-size:28px;font-weight:700;letter-spacing:0.18em"

/**
 * One key per code, built once and kept by the Mailer client's own retries. It is random as well
 * as numbered: SQLite gives a deleted code's id to the next one, and a repeated key mails nobody.
 */
export function codeIdempotencyKey(codeId: number): string {
  return `ucty-code:${codeId}:${randomUUID()}`
}

export function codeEmail(details: { code: string; codeId: number; to: string }): MailMessage {
  let subject = `Kód ${details.code}`
  let body = [
    `<p style="${PARAGRAPH_STYLE}">${escapeHtml(keepOneLetterWords('Váš kód pro žádost o účet na doméně spolku:'))}</p>`,
    `<p style="${CODE_STYLE}">${escapeHtml(details.code)}</p>`,
    `<p style="${PARAGRAPH_STYLE}">${escapeHtml(keepOneLetterWords('Platí 15 minut. Pokud jste o účet nežádali, e-mail smažte.'))}</p>`,
    houseEnding({
      reason:
        'Tento e-mail jsme vám poslali, protože někdo uvedl tuto adresu jako kontaktní e-mail v žádosti o účet.',
      signOff: 'S pozdravem',
    }),
  ].join('')

  return {
    htmlBody: htmlDocument(subject, body),
    idempotencyKey: codeIdempotencyKey(details.codeId),
    name: SENDER_NAME,
    subject,
    to: details.to,
  }
}
