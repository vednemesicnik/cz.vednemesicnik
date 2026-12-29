/** What every e-mail of Žádosti shares: the sender's name, the parts of a body, the document around it. */

/** The display name of `zadosti@`, named for the app as `publikace@`'s and `schuzky@`'s are. */
export const SENDER_NAME = 'Žádosti Vedneměsíčník'

/*
 * The logo above the body, the font stack and the ending every e-mail of the apps carries
 * (`11a`–`11e`) are every app's (server-kit).
 */
export { escapeHtml, htmlDocument } from '@vednemesicnik/server-kit/mail/document.server.ts'
export { houseEnding } from '@vednemesicnik/server-kit/mail/house-ending.server.ts'

/* The paragraph, the button and the card of every app's e-mails, and what a person typed as HTML. */
export {
  emailButton,
  emailCard,
  emailText,
  typedParagraphs,
} from '@vednemesicnik/server-kit/mail/body.server.ts'
