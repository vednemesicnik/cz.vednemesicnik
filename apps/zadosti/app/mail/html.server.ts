/** What every e-mail of Žádosti shares: the sender's name, the styles, the document around a body. */

import { PARAGRAPH_STYLE } from '@vednemesicnik/server-kit/mail/body.server.ts'
import { escapeHtml } from '@vednemesicnik/server-kit/mail/document.server.ts'
import { keepOneLetterWords } from '@vednemesicnik/ui/public/typography.ts'

/** The display name of `zadosti@`, named for the app as `publikace@`'s and `schuzky@`'s are. */
export const SENDER_NAME = 'Žádosti Vedneměsíčník'

/*
 * The logo above the body, the font stack and the ending every e-mail of the apps carries
 * (`11a`–`11e`) are every app's (server-kit).
 */
export { escapeHtml, htmlDocument } from '@vednemesicnik/server-kit/mail/document.server.ts'
export { houseEnding } from '@vednemesicnik/server-kit/mail/house-ending.server.ts'

/* The paragraph and the button of every app's e-mails, and what holds for their colours. */
export { emailButton, PARAGRAPH_STYLE } from '@vednemesicnik/server-kit/mail/body.server.ts'

/* A reason somebody wrote, on a ground of its own with its own text colour, its line breaks kept
   (`11d`, `11h`), and the line that introduces it. */
export const QUOTE_STYLE =
  'margin:0 0 16px;padding:12px 16px;border-radius:8px;background:#f4f6f8;color:#121418;font-size:15px;line-height:1.55;white-space:pre-line'

export const LABEL_STYLE = 'margin:0 0 8px;font-size:15px;line-height:1.6'

/** A paragraph of plain text, no line of which ends in a one-letter word. */
export function paragraph(text: string, style: string = PARAGRAPH_STYLE): string {
  return `<p style="${style}">${escapeHtml(keepOneLetterWords(text))}</p>`
}
