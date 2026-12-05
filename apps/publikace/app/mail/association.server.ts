import { escapeHtml } from '@vednemesicnik/server-kit/mail/document.server.ts'
import { keepOneLetterWords } from '@vednemesicnik/ui/public/typography.ts'

/* The logo (`f1a2evxo`) and the document around a body are every app's (server-kit). */
export {
  EMAIL_LOGO_URL,
  escapeHtml,
  htmlDocument,
} from '@vednemesicnik/server-kit/mail/document.server.ts'

/**
 * The association that publishes the magazine, as its contracts and e-mails name it. The IČO is
 * a public registration number, kept here once rather than in every template, as the scripts keep
 * it in theirs.
 */
export const ASSOCIATION_NAME = 'Vedneměsíčník, z. s.'
export const ASSOCIATION_ID = '22851356'

/** Every e-mail the app sends is signed by the magazine, the same as the scripts sign theirs. */
export const SENDER_NAME = 'Publikace Vedneměsíčník'

/*
 * The styles every e-mail shares. None sets a text or background colour: what an e-mail does not
 * set, a mail client in dark mode does not have to invert (`20d`, `21c`).
 */
export const PARAGRAPH_STYLE = 'margin:0 0 16px;font-size:15px;line-height:1.6'
export const SMALL_STYLE = 'margin:0 0 8px;font-size:13px;line-height:1.6'

/**
 * The ending of every e-mail, in the shape of the donation confirmation (`mpz96z33`): the sign-off
 * and the magazine's name, the line about questions, the association with its IČO, and why the
 * e-mail came. Every part is the e-mail's own text, so its one-letter words are kept with the next.
 */
export function houseEnding(ending: { question: string; reason: string; signOff: string }): string {
  return [
    `<p style="margin:24px 0 0;font-size:15px;line-height:1.6">${escapeHtml(keepOneLetterWords(ending.signOff))}</p>`,
    `<p style="margin:0 0 24px;font-size:15px;line-height:1.6;font-weight:600">Vedneměsíčník</p>`,
    `<p style="${SMALL_STYLE}">${escapeHtml(keepOneLetterWords(ending.question))}</p>`,
    `<p style="${SMALL_STYLE}">${escapeHtml(ASSOCIATION_NAME)} IČO: ${ASSOCIATION_ID}</p>`,
    `<p style="${SMALL_STYLE}">${escapeHtml(keepOneLetterWords(ending.reason))}</p>`,
  ].join('')
}
