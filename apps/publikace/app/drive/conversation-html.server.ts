import { escapeHtml } from '../mail/association.server.ts'
import type { ConversationMessage } from '../mail/reply-check.server.ts'
import { cleanMailHtml } from './clean-mail-html.server.ts'

/**
 * The whole conversation of a consent as the page its PDF is made from: who gave it and to what,
 * and under that every message, the request included, with its head and its text. Its words are the
 * ones every consent archived before has, so it does not follow the screens' wording.
 */

export type ConversationPage = {
  /** The lines under the heading, each with its label. */
  facts: readonly { label: string; value: string }[]
  heading: string
  madeAt: Temporal.Instant
  messages: readonly ConversationMessage[]
  /** What a person decided about the reply, or `null` for one that says it itself. */
  note: string | null
}

/**
 * What the messages of a page may take together, far more than a conversation of people. The page
 * is held several times over on its way to Drive, so it also bounds the memory.
 */
const MAX_MESSAGES_LENGTH = 8_000_000

const META = 'color:#888888;font-size:9pt;margin:0 0 3pt'

/** `05.12.2026 09:30` in Prague. */
function recordTime(instant: Temporal.Instant): string {
  let time = instant.toZonedDateTimeISO('Europe/Prague')
  let padded = (part: number) => String(part).padStart(2, '0')
  let date = `${padded(time.day)}.${padded(time.month)}.${time.year}`
  return `${date} ${padded(time.hour)}:${padded(time.minute)}`
}

/**
 * The checker gives the plain text as the body of a message that came without any HTML. It is also
 * what the reply was judged by, so it stands in for an HTML too large to be read. `null` when
 * neither fits in `room`.
 */
function messageText({ body, plainBody }: ConversationMessage, room: number): string | null {
  let cleaned = body === '' || body === plainBody ? null : cleanMailHtml(body, room)
  if (cleaned !== null) return `<div>${cleaned}</div>`
  if (plainBody.length > room) return null
  return `<p>${escapeHtml(plainBody).replaceAll(/\r\n|\r|\n/g, '<br>')}</p>`
}

function messageSection(message: ConversationMessage, room: number): string | null {
  let messageBody = messageText(message, room)
  if (messageBody === null) return null
  let head = [
    ['Od', message.from],
    ['Komu', message.to],
    ['Datum', recordTime(message.sentAt)],
    ['Předmět', message.subject],
    ['Message-ID', message.id],
  ] as const
  let lines = head.map(
    ([label, value]) => `<p style="${META}"><b>${label}:</b> ${escapeHtml(value)}</p>`,
  )
  return `${lines.join('')}${messageBody}<hr>`
}

/** The page, or `null` for a conversation too long to file: never one with a text cut short. */
export function conversationHtml(page: ConversationPage): string | null {
  let room = MAX_MESSAGES_LENGTH
  let sections: string[] = []
  for (let message of page.messages) {
    let section = messageSection(message, room)
    if (section === null || section.length > room) return null
    room -= section.length
    sections.push(section)
  }
  let facts = page.facts.map(
    ({ label, value }) =>
      `<p style="${META}">${escapeHtml(label)}: <b>${escapeHtml(value)}</b></p>`,
  )
  let note = page.note === null ? '' : `<p style="${META}"><b>${escapeHtml(page.note)}</b></p>`
  return `<!doctype html><html lang="cs"><head><meta charset="utf-8"></head><body style="font-family:Arial,sans-serif;font-size:10pt"><h1 style="font-size:13pt">${escapeHtml(page.heading)}</h1>${facts.join('')}<p style="${META}">Vygenerováno: ${recordTime(page.madeAt)}</p>${note}<hr>${sections.join('')}</body></html>`
}
