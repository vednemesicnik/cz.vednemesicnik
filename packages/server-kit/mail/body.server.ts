import { keepOneLetterWords } from '@vednemesicnik/ui/public/typography.ts'

import { EMAIL_FONT_FAMILY, escapeHtml } from './document.server.ts'
import { EMAIL_COLORS } from './email-colors.ts'

/*
 * The parts the bodies of the apps' e-mails are put together from, as the design system draws them
 * (`EmailMessage`): an app gives the words, never a value. Outlook for Windows keeps a padding only
 * on a table's cell, so whatever has a ground, a line or a space of its own is a table.
 */

const TABLE = '<table role="presentation" cellpadding="0" cellspacing="0" border="0"'

const PARAGRAPH_STYLES = {
  /** The line that names the card, the list or the button right under it. */
  label: 'margin:0 0 8px;font-size:15px;line-height:1.6',
  /** About the message itself, such as how long a link works. */
  small: 'margin:0 0 16px;font-size:13px;line-height:1.6',
  text: 'margin:0 0 16px;font-size:15px;line-height:1.6',
}

export type ParagraphKind = keyof typeof PARAGRAPH_STYLES

export const PARAGRAPH_STYLE = PARAGRAPH_STYLES.text

/** A paragraph of HTML: whatever a person typed is escaped before it comes here. */
export function emailParagraph(html: string, kind: ParagraphKind = 'text'): string {
  return `<p style="${PARAGRAPH_STYLES[kind]}">${html}</p>`
}

/** A paragraph of the app's own words, no line of which ends in a one-letter word. */
export function emailText(text: string, kind: ParagraphKind = 'text'): string {
  return emailParagraph(escapeHtml(keepOneLetterWords(text)), kind)
}

/**
 * What a person typed, as the HTML of its paragraphs: an empty line starts a new one, a single
 * break stays a break. It is written into the HTML because Outlook for Windows ignores
 * `white-space`. The words stay as typed, untied.
 */
export function typedParagraphs(text: string): string[] {
  return text
    .replaceAll('\r\n', '\n')
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter((part) => part !== '')
    .map((part) => escapeHtml(part).replaceAll('\n', '<br>'))
}

export type SpaceUnder = {
  /**
   * Nothing of the message follows but its ending, or the item it closes ends with it: whatever
   * comes next brings its own space, and a cell's padding would add to it.
   */
  isLast?: boolean
}

const CARD_STYLE = [
  `padding:16px;border:1px solid ${EMAIL_COLORS.cardLine};border-radius:8px`,
  `background-color:${EMAIL_COLORS.cardGround};color:${EMAIL_COLORS.cardText}`,
  `font-family:${EMAIL_FONT_FAMILY};font-size:15px;line-height:1.6;overflow-wrap:anywhere`,
].join(';')

/**
 * A paragraph of a card: its HTML, or a record the text lists, which is indented. What a person
 * typed comes through `typedParagraphs`, or escaped.
 */
export type CardParagraph = string | { record: string }

/**
 * A text that is not the message's own: a contract the reader accepts by a reply, or a reason a
 * person wrote. A contract has its `heading` in the card; a reason has none, and a `label` above
 * the card names it. The numbers of a contract's records are typed: a list element's would get into
 * the text a client quotes, which the reply check compares with the e-mail.
 */
export function emailCard(
  paragraphs: readonly CardParagraph[],
  { heading, isLast = false }: SpaceUnder & { heading?: string } = {},
): string {
  let content = paragraphs.map((paragraph, index) => {
    let under = index === paragraphs.length - 1 ? '0' : '12px'
    return typeof paragraph === 'string'
      ? `<p style="margin:0 0 ${under}">${paragraph}</p>`
      : `<p style="margin:0 0 ${under} 12px">${paragraph.record}</p>`
  })
  if (heading !== undefined) {
    let title = escapeHtml(keepOneLetterWords(heading))
    content.unshift(`<p style="margin:0 0 12px;font-weight:700">${title}</p>`)
  }
  let card = `${TABLE} width="100%" style="border-collapse:separate"><tr><td style="${CARD_STYLE}">${content.join('')}</td></tr></table>`
  return `${TABLE} width="100%"><tr><td style="padding:0 0 ${isLast ? '0' : '16px'}">${card}</td></tr></table>`
}

/* On the cell and on the link, so the label stands on its ground whichever a client drops. */
const FILLED = `background-color:${EMAIL_COLORS.buttonGround};color:${EMAIL_COLORS.buttonText}`

/*
 * 44 px high with either variant's own padding, the size a thumb needs; the outline's leaves room
 * for its border. Outlook for Windows takes `mso-padding-alt` of the cell and none of the link.
 */
const BUTTON_VARIANTS = {
  outline: {
    cell: `border:1px solid ${EMAIL_COLORS.line};border-radius:8px;mso-padding-alt:11px 19px`,
    link: 'padding:11px 19px;color:inherit',
  },
  primary: {
    cell: `border-radius:8px;${FILLED};mso-padding-alt:12px 20px`,
    link: `padding:12px 20px;border-radius:8px;${FILLED}`,
  },
}

const BUTTON_LINK_STYLE = `font-family:${EMAIL_FONT_FAMILY};font-size:15px;line-height:20px;font-weight:600;text-decoration:none;mso-padding-alt:0`

export type EmailButton = {
  /** What a screen reader says for one of several buttons with the same label; starts with it. */
  ariaLabel?: string
  href: string
  label: string
}

function buttonTable(
  { ariaLabel, href, label }: EmailButton,
  variant: keyof typeof BUTTON_VARIANTS,
): string {
  let { cell, link } = BUTTON_VARIANTS[variant]
  let name = ariaLabel === undefined ? '' : ` aria-label="${escapeHtml(ariaLabel)}"`
  return `${TABLE} style="border-collapse:separate"><tr><td style="${cell}"><a href="${escapeHtml(href)}"${name} style="display:inline-block;${link};${BUTTON_LINK_STYLE}">${escapeHtml(label)}</a></td></tr></table>`
}

/**
 * A link drawn as the design's button: `primary` for the one thing the e-mail is for, `outline` for
 * another answer. Answers that exclude each other are two buttons, one under the other.
 */
export function emailButton(
  href: string,
  label: string,
  {
    ariaLabel,
    isLast = false,
    variant = 'primary',
  }: Pick<EmailButton, 'ariaLabel'> & SpaceUnder & { variant?: keyof typeof BUTTON_VARIANTS } = {},
): string {
  let button = buttonTable({ ariaLabel, href, label }, variant)
  return `${TABLE}><tr><td style="padding:0 0 ${isLast ? '0' : '24px'}">${button}</td></tr></table>`
}

/**
 * Two ways that are both open at once, side by side where they fit and under each other on a
 * phone. White space between the two tables would add to the gap their cells carry.
 */
export function emailButtonPair(primary: EmailButton, outline: EmailButton): string {
  let beside = (space: string, button: string) =>
    `${TABLE} style="display:inline-block;vertical-align:top"><tr><td style="padding:${space}">${button}</td></tr></table>`
  return `<div style="margin:0 0 12px">${beside('0 12px 12px 0', buttonTable(primary, 'primary'))}${beside('0 0 12px', buttonTable(outline, 'outline'))}</div>`
}
