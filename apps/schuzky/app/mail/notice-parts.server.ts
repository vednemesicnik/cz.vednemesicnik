import { emailButton, PARAGRAPH_STYLE } from '@vednemesicnik/server-kit/mail/body.server.ts'
import { escapeHtml, htmlDocument } from '@vednemesicnik/server-kit/mail/document.server.ts'
import { houseEnding } from '@vednemesicnik/server-kit/mail/house-ending.server.ts'
import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { lineDay, wallTime, zoneName } from '../domain/time.ts'
import type { Notice, NoticeMeeting } from './send-notice.server.ts'

/*
 * What the app's e-mails are put together from (`10b`, `14h`, `14u`, `17f`). A title and a name
 * are somebody's text: they are escaped and never tied, so they read as typed.
 */

/** The display name of `schuzky@`, named for the app as `zadosti@`'s and `publikace@`'s are. */
const SENDER_NAME = 'Schůzky Vedneměsíčník'

const SMALL_STYLE = 'margin:0 0 16px;font-size:13px;line-height:1.6'

const LABEL_STYLE = 'margin:0 0 8px;font-size:15px;line-height:1.6'

const LIST_STYLE = 'margin:0 0 16px;padding:0 0 0 18px;font-size:15px;line-height:1.6'

const ITEM_STYLE = 'margin:0 0 4px'

/** The meeting's title as a sentence of `prose` takes it, in bold. */
type Title = { title: string }

type Prose = (strings: TemplateStringsArray, ...values: readonly (string | Title)[]) => string

function proseIn(style: string): Prose {
  return (strings, ...values) => {
    let html = values.map((value) =>
      typeof value === 'string' ? escapeHtml(value) : `<b>${escapeHtml(value.title)}</b>`,
    )
    return `<p style="${style}">${tied(strings, ...html)}</p>`
  }
}

/** A paragraph: the template's own words tied, every value escaped and as typed. */
export const prose = proseIn(PARAGRAPH_STYLE)

/** A paragraph in the small print under the button. */
export const smallProse = proseIn(SMALL_STYLE)

/** The line that introduces a list of dates. */
export const label = proseIn(LABEL_STYLE)

/** `út 1. prosince, 18:00–19:30`: a proposed date in a list. */
export function dateLine({ end, start }: { end: string; start: string }): string {
  let startsAt = Temporal.PlainDateTime.from(start)
  let endsAt = Temporal.PlainDateTime.from(end)
  return `${lineDay(startsAt.toPlainDate())}, ${wallTime(startsAt)}–${wallTime(endsAt)}`
}

/**
 * `út 1. prosince, 18:00–19:30 SEČ`: a date the reader is to vote on. Only here does the zone help:
 * once a date is confirmed, the event shows it in the reader's own time.
 */
export function voteDateLine(date: { end: string; start: string }): string {
  return `${dateLine(date)}\u00a0${zoneName(Temporal.PlainDateTime.from(date.start))}`
}

/** A date that starts at `start` and lasts as long as the meeting is to. */
export function dateOf(meeting: NoticeMeeting, start: string): { end: string; start: string } {
  let end = Temporal.PlainDateTime.from(start).add({ minutes: meeting.durationMinutes })
  return { end: end.toString({ smallestUnit: 'minute' }), start }
}

/** A list of lines the app wrote. */
export function list(lines: readonly string[]): string {
  let items = lines.map((line) => `<li style="${ITEM_STYLE}">${escapeHtml(line)}</li>`)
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
