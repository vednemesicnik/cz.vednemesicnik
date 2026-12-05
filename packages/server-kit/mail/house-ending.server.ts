import { keepOneLetterWords } from '@vednemesicnik/ui/public/typography.ts'

import { escapeHtml } from './document.server.ts'

/**
 * The association that publishes the magazine, as its contracts and e-mails name it. The IČO is
 * a public registration number, kept here once rather than in every template, as the scripts keep
 * it in theirs.
 */
export const ASSOCIATION_NAME = 'Vedneměsíčník, z. s.'
export const ASSOCIATION_ID = '22851356'

const SMALL_LINE_STYLE = 'margin:0 0 8px;font-size:13px;line-height:1.6'

/** An e-mail's own lines of the ending; an e-mail nobody should answer has no `question`. */
export type HouseEndingLines = { question?: string; reason: string; signOff: string }

/**
 * The ending of every e-mail of the apps, in the shape of the donation confirmation (`mpz96z33`):
 * the sign-off and the magazine's name, the line about questions, the association with its IČO,
 * and why the e-mail came. Every line is the e-mail's own text, so its one-letter words are kept
 * with the next. One shape for every app (`4b6ce4pa`): its small lines set no colour and no
 * opacity, so a mail client in dark mode has nothing to invert.
 */
export function houseEnding(lines: HouseEndingLines): string {
  let small = (text: string) => `<p style="${SMALL_LINE_STYLE}">${escapeHtml(text)}</p>`

  return [
    `<p style="margin:24px 0 0;font-size:15px;line-height:1.6">${escapeHtml(keepOneLetterWords(lines.signOff))}</p>`,
    `<p style="margin:0 0 24px;font-size:15px;line-height:1.6;font-weight:600">Vedneměsíčník</p>`,
    lines.question === undefined ? '' : small(keepOneLetterWords(lines.question)),
    small(`${ASSOCIATION_NAME} IČO: ${ASSOCIATION_ID}`),
    small(keepOneLetterWords(lines.reason)),
  ].join('')
}
