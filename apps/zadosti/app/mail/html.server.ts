/** What every e-mail of Žádosti shares: the sender's name, the styles, the document around a body. */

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
