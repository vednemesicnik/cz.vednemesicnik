/* The logo (`f1a2evxo`) and the document around a body are every app's (server-kit). */
export {
  EMAIL_LOGO_URL,
  escapeHtml,
  htmlDocument,
} from '@vednemesicnik/server-kit/mail/document.server.ts'

/* The association's name and IČO and the ending's shape are every app's (server-kit). */
export {
  ASSOCIATION_ID,
  ASSOCIATION_NAME,
  houseEnding,
} from '@vednemesicnik/server-kit/mail/house-ending.server.ts'

/* The paragraph, the card and the buttons are every app's (server-kit), as the design draws them. */
export {
  emailButton,
  emailButtonPair,
  emailCard,
  emailParagraph,
  emailText,
  typedParagraphs,
} from '@vednemesicnik/server-kit/mail/body.server.ts'
export { EMAIL_COLORS } from '@vednemesicnik/server-kit/mail/email-colors.ts'

/** Every e-mail the app sends is signed by the magazine, the same as the scripts sign theirs. */
export const SENDER_NAME = 'Publikace Vedneměsíčník'
