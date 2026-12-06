/** What every e-mail of Účty shares: the sender's name, the styles, the document around a body. */

/** The display name of `ucty@`, named for the app as `publikace@`'s and `schuzky@`'s are. */
export const SENDER_NAME = 'Účty Vedneměsíčník'

/*
 * The logo above the body, the font stack and the ending every e-mail of the apps carries
 * (`11a`–`11e`, `4b6ce4pa`) are every app's (server-kit).
 */
export { escapeHtml, htmlDocument } from '@vednemesicnik/server-kit/mail/document.server.ts'
export { houseEnding } from '@vednemesicnik/server-kit/mail/house-ending.server.ts'

/*
 * Text sets no colour, so a mail client in dark mode has nothing to invert; a muted label is
 * muted by opacity. Only a filled area, the button and the quote (`11b`, `11d`), sets a ground,
 * and always its text's colour with it, so the pair stays readable in either mode.
 */
export const PARAGRAPH_STYLE = 'margin:0 0 16px;font-size:15px;line-height:1.6'
