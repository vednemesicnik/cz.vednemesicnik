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

/** An e-mail's own lines of the ending. */
export type HouseEndingLines = {
  /**
   * Whether the e-mail tied its one-letter words itself (`tied`), so a title or a name a person
   * typed stays as typed. Without it every line is tied here.
   */
  areTied?: boolean
  /** Where an answer goes; an e-mail nobody should answer has none. */
  question?: string
  reason: string
  /** When the reader's data is deleted, a paragraph each, for a reader whose data the app keeps. */
  retention?: readonly string[]
  /** Left out by an e-mail the magazine's name alone signs. */
  signOff?: string
}

/**
 * The ending of every e-mail of the apps, in the shape of the donation confirmation: the
 * sign-off and the magazine's name, the line about questions, when the reader's data is deleted,
 * the association with its IČO, and why the e-mail came. One shape for every app: its small lines
 * set no colour and no opacity, so a mail client in dark mode has nothing to invert.
 */
export function houseEnding(lines: HouseEndingLines): string {
  let keep = lines.areTied === true ? (text: string) => text : keepOneLetterWords
  let small = (text: string) => `<p style="${SMALL_LINE_STYLE}">${escapeHtml(text)}</p>`

  return [
    lines.signOff === undefined
      ? ''
      : `<p style="margin:24px 0 0;font-size:15px;line-height:1.6">${escapeHtml(keep(lines.signOff))}</p>`,
    `<p style="margin:${lines.signOff === undefined ? '24px' : '0'} 0 24px;font-size:15px;line-height:1.6;font-weight:600">Vedneměsíčník</p>`,
    lines.question === undefined ? '' : small(keep(lines.question)),
    ...(lines.retention ?? []).map((line) => small(keep(line))),
    small(`${ASSOCIATION_NAME} IČO: ${ASSOCIATION_ID}`),
    small(keep(lines.reason)),
  ].join('')
}
