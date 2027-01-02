import {
  emailButton,
  emailParagraph,
  type ParagraphKind,
} from '@vednemesicnik/server-kit/mail/body.server.ts'
import { escapeHtml, htmlDocument } from '@vednemesicnik/server-kit/mail/document.server.ts'
import { houseEnding } from '@vednemesicnik/server-kit/mail/house-ending.server.ts'
import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { ArrangementChange } from '../domain/guest-news.ts'
import { lineDay, longDay, wallTime, zoneName } from '../domain/time.ts'
import type { Notice, NoticeArrangement, NoticeMeeting } from './send-notice.server.ts'

/*
 * What the app's e-mails are put together from (`10b`, `14h`, `14u`, `14ah`–`14aj`, `17f`). A
 * title, a name and a place are somebody's text: they are escaped and never tied, so they read as typed.
 */

/** The display name of `schuzky@`, named for the app as `zadosti@`'s and `publikace@`'s are. */
const SENDER_NAME = 'Schůzky Vedneměsíčník'

/* Indented by a margin, since Outlook for Windows ignores a list's padding. */
const LIST_STYLE = 'margin:0 0 16px 18px;padding:0;font-size:15px;line-height:1.6'

const ITEM_STYLE = 'margin:0 0 4px'

/** The meeting's title as a sentence of `prose` takes it, in bold. */
type Title = { title: string }

type Prose = (strings: TemplateStringsArray, ...values: readonly (string | Title)[]) => string

function proseIn(kind: ParagraphKind): Prose {
  return (strings, ...values) => {
    let html = values.map((value) =>
      typeof value === 'string' ? escapeHtml(value) : `<b>${escapeHtml(value.title)}</b>`,
    )
    return emailParagraph(tied(strings, ...html), kind)
  }
}

/** A paragraph: the template's own words tied, every value escaped and as typed. */
export const prose = proseIn('text')

/** A paragraph in the small print under the button. */
export const smallProse = proseIn('small')

/** The line that introduces a list of dates. */
export const label = proseIn('label')

/** `út 1. prosince, 18:00–19:30`: a proposed date in a list. */
export function dateLine({ end, start }: { end: string; start: string }): string {
  let startsAt = Temporal.PlainDateTime.from(start)
  let endsAt = Temporal.PlainDateTime.from(end)
  return `${lineDay(startsAt.toPlainDate())}, ${wallTime(startsAt)}–${wallTime(endsAt)}`
}

/**
 * `út 1. prosince, 18:00–19:30 SEČ`: a date the reader is to vote on, with the zone for one who
 * may be abroad.
 */
export function voteDateLine(date: { end: string; start: string }): string {
  return `${dateLine(date)}\u00a0${zoneName(Temporal.PlainDateTime.from(date.start))}`
}

/**
 * `úterý 1. prosince 2026, 18:00–19:30`: a confirmed date in full, which may be the only record of
 * it a guest keeps.
 */
export function fullDateLine({ end, start }: { end: string; start: string }): string {
  let startsAt = Temporal.PlainDateTime.from(start)
  let endsAt = Temporal.PlainDateTime.from(end)
  let day = `${longDay(startsAt.toPlainDate())} ${startsAt.year}`
  return `${day}, ${wallTime(startsAt)}–${wallTime(endsAt)}`
}

/**
 * When and where a confirmed meeting is (`14ah`, `14ai`), what is new of it in bold: the date with
 * its zone, since the reader may have no event that would show it in their own time; the place as
 * typed, or that there is none when one was dropped; and where the Meet link is.
 */
export function arrangementLines(
  now: NoticeArrangement,
  { isDateNew, place }: ArrangementChange,
): ListLine[] {
  let date = `${fullDateLine(now)}\u00a0${zoneName(Temporal.PlainDateTime.from(now.start))}`
  let where = place === 'dropped' ? tied`Nové místo není uvedené.` : now.place
  return [
    { isBold: isDateNew, text: date },
    ...(where === '' ? [] : [{ isBold: place !== 'kept', text: where }]),
    ...(now.hasMeet
      ? [tied`Odkaz na Google Meet najdete na stránce schůzky. Může se tam objevit až za chvíli.`]
      : []),
  ]
}

/** A date that starts at `start` and lasts as long as the meeting is to. */
export function dateOf(meeting: NoticeMeeting, start: string): { end: string; start: string } {
  let end = Temporal.PlainDateTime.from(start).add({ minutes: meeting.durationMinutes })
  return { end: end.toString({ smallestUnit: 'minute' }), start }
}

type ListLine = string | { isBold: boolean; text: string }

/** A list of lines, each escaped. */
export function list(lines: readonly ListLine[]): string {
  let items = lines.map((line) => {
    let { isBold, text } = typeof line === 'string' ? { isBold: false, text: line } : line
    let html = isBold ? `<b>${escapeHtml(text)}</b>` : escapeHtml(text)
    return `<li style="${ITEM_STYLE}">${html}</li>`
  })
  return `<ul style="${LIST_STYLE}">${items.join('')}</ul>`
}

/** Under the button: whose link it is, or the account that opens it. */
export function accessNote({ isGuest, to }: { isGuest: boolean; to: string }): string {
  return isGuest
    ? smallProse`Tento osobní odkaz platí jen pro vás a pro tuto schůzku. Nepřeposílejte ho.`
    : smallProse`Přihlásíte se účtem ${to}.`
}

/** The line that closes every e-mail to somebody invited. */
export function invitedReason(meeting: NoticeMeeting): string {
  return tied`Tento e-mail se týká schůzky ${meeting.title}, mezi jejíž pozvané patříte.`
}

/**
 * The whole e-mail around its own sentences: the greeting above them, the button and what stands
 * under it, and the ending. An e-mail with an organiser is answered to them, and says so.
 */
export function noticeMessage(
  notice: Notice,
  parts: {
    /** The button's label; it opens the notice's link. */
    button: string
    middle: readonly string[]
    reason: string
    /** When the reader's data is deleted, for a reader without an account. */
    retention?: readonly string[]
    subject: string
    under: readonly string[]
  },
): MailMessage {
  let replyTo = 'organiser' in notice ? notice.organiser.email : undefined
  let body = [
    prose`Dobrý den,`,
    ...parts.middle,
    emailButton(notice.link, parts.button),
    ...parts.under,
    houseEnding({
      areTied: true,
      question:
        replyTo === undefined
          ? undefined
          : tied`Odpovědí na tento e-mail píšete organizátorovi schůzky.`,
      reason: parts.reason,
      retention: parts.retention,
      signOff: tied`S pozdravem`,
    }),
  ].join('')

  return {
    htmlBody: htmlDocument(parts.subject, body),
    idempotencyKey: notice.idempotencyKey,
    name: SENDER_NAME,
    ...(replyTo === undefined ? {} : { replyTo }),
    subject: parts.subject,
    to: notice.to,
  }
}
