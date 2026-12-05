/** What every e-mail of Účty shares: the sender's name, the styles, the document around a body. */

/** The display name of `oznameni@`, the one the web's e-mails from it carry too. */
export const SENDER_NAME = 'Oznámení Vedneměsíčník'

/* The logo above the body and the font stack are every app's (server-kit). */
export { escapeHtml, htmlDocument } from '@vednemesicnik/server-kit/mail/document.server.ts'

/*
 * Text sets no colour, so a mail client in dark mode has nothing to invert; a muted line is
 * muted by opacity. Only a filled area, the button and the quote (`11b`, `11d`), sets a ground,
 * and always its text's colour with it, so the pair stays readable in either mode.
 */
export const PARAGRAPH_STYLE = 'margin:0 0 16px;font-size:15px;line-height:1.6'

export const SMALL_STYLE = 'margin:0;font-size:13px;line-height:1.5;opacity:0.7'
