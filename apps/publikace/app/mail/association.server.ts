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

/** Every e-mail the app sends is signed by the magazine, the same as the scripts sign theirs. */
export const SENDER_NAME = 'Publikace Vedneměsíčník'

/*
 * The styles every e-mail shares. None sets a text or background colour: what an e-mail does not
 * set, a mail client in dark mode does not have to invert (`20d`, `21c`).
 */
export const PARAGRAPH_STYLE = 'margin:0 0 16px;font-size:15px;line-height:1.6'
export const SMALL_STYLE = 'margin:0 0 8px;font-size:13px;line-height:1.6'
