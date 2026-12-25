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
 * The code e-mail (`11a`, `11f`, `11i`, `11m`), after _Pokračovat_ and after _Poslat nový kód_.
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
 * One key per code, kept by the Mailer client's own retries: a code is sent once, and a new code
 * is a new row with an ID of its own.
 */
export function codeIdempotencyKey(codeId: string): string {
  return `zadosti-code:${codeId}`
}

/** What the e-mail says the code is for, by the kind of the request. */
export type CodeEmailWords = {
  /** Who should delete the e-mail, after how long the code is valid. */
  otherwise: string
  /** Why the e-mail came to the address. */
  reason: string
  /** What the code belongs to, before the code. */
  title: string
}

export const ACCOUNT_CODE_WORDS: CodeEmailWords = {
  otherwise: 'Pokud jste o účet nežádali, e-mail smažte.',
  reason:
    'Tento e-mail jsme vám poslali, protože někdo uvedl tuto adresu jako kontaktní e-mail v žádosti o účet.',
  title: 'Váš kód pro žádost o účet na doméně spolku:',
}

export const DONATION_CODE_WORDS: CodeEmailWords = {
  otherwise: 'Pokud jste o potvrzení nežádali, e-mail smažte.',
  reason:
    'Tento e-mail jsme vám poslali, protože někdo uvedl tuto adresu jako kontaktní e-mail v žádosti o potvrzení o daru.',
  title: 'Váš kód pro žádost o potvrzení o daru:',
}

export const ENROLMENT_CODE_WORDS: CodeEmailWords = {
  otherwise: 'Pokud jste o kód nežádali, e-mail smažte.',
  reason:
    'Tento e-mail jsme vám poslali, protože někdo uvedl tuto adresu jako kontaktní e-mail v přihlášce do redakce.',
  title: 'Váš kód pro přihlášku do redakce:',
}

export const MEMBERSHIP_CODE_WORDS: CodeEmailWords = {
  otherwise: 'Pokud jste o kód nežádali, e-mail smažte.',
  reason:
    'Tento e-mail jsme vám poslali, protože někdo uvedl tuto adresu jako kontaktní e-mail v přihlášce do spolku.',
  title: 'Váš kód k ověření e-mailu pro přihlášku do spolku:',
}

export function codeEmail(details: {
  code: string
  codeId: string
  to: string
  words: CodeEmailWords
}): MailMessage {
  let { words } = details
  let subject = `Kód ${details.code}`
  let body = [
    `<p style="${PARAGRAPH_STYLE}">${escapeHtml(keepOneLetterWords(words.title))}</p>`,
    `<p style="${CODE_STYLE}">${escapeHtml(details.code)}</p>`,
    `<p style="${PARAGRAPH_STYLE}">${escapeHtml(keepOneLetterWords(`Platí 15 minut. ${words.otherwise}`))}</p>`,
    houseEnding({
      reason: words.reason,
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
