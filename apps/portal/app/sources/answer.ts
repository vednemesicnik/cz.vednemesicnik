import type { Source } from './catalogue.ts'

/*
 * A source's answer, read under the contract (`security.md` § The sources): counts, a time and a
 * link, never a name, a title or a field the contract does not know. What it keeps is all that is
 * stored and drawn.
 */

/** The most a source's answer may weigh; a longer one counts as no answer. */
export const ANSWER_BYTE_LIMIT = 16 * 1024

/** The most cards one answer may carry. */
export const MAX_CARDS = 10

/** The largest figure a card may show. */
export const MAX_COUNT = 9999

/** One card of a source, as the contract keeps it. */
export type SourceCard = {
  count: number
  /** The nearest deadline, as a day. */
  dueOn: Temporal.PlainDate | null
  /** Where the work is done: on the source's own origin. */
  href: string
  kind: string
  /** Since when the oldest thing waits. */
  oldestAt: Temporal.Instant | null
  /** Of how many, on a progress card. */
  total: number | null
}

export type ReadAnswer =
  | {
      ok: true
      cards: SourceCard[]
      /** The field each left-out card failed on, for the report, which names no address. */
      dropped: string[]
    }
  /* The answer as a whole is outside the contract: it counts as no answer. */
  | { ok: false; reason: string }

const DAY = /^\d{4}-\d{2}-\d{2}$/

function isFigure(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_COUNT
}

function isOnOrigin(value: unknown, origin: string): value is string {
  if (typeof value !== 'string') return false
  try {
    let url = new URL(value)
    return url.origin === origin && url.username === '' && url.password === ''
  } catch {
    return false
  }
}

function instantOf(value: unknown): Temporal.Instant | null | undefined {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string') return undefined
  try {
    return Temporal.Instant.from(value)
  } catch {
    return undefined
  }
}

function dayOf(value: unknown): Temporal.PlainDate | null | undefined {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string' || !DAY.test(value)) return undefined
  try {
    return Temporal.PlainDate.from(value)
  } catch {
    return undefined
  }
}

/** One card under the contract, or the field it failed on. */
function readCard(raw: unknown, source: Source, origin: string): SourceCard | { field: string } {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { field: 'card' }
  let { count, dueOn, href, kind, oldestAt, total } = raw as Record<string, unknown>
  if (typeof kind !== 'string' || !Object.hasOwn(source.kinds, kind)) return { field: 'kind' }
  let sourceKind = source.kinds[kind]
  if (!isFigure(count)) return { field: 'count' }
  if (!isOnOrigin(href, origin)) return { field: 'href' }
  let since = instantOf(oldestAt)
  if (since === undefined) return { field: 'oldestAt' }
  let due = dayOf(dueOn)
  if (due === undefined) return { field: 'dueOn' }
  let of: number | null = null
  if (sourceKind.group === 'progress' && total !== undefined && total !== null) {
    if (!isFigure(total) || total < count) return { field: 'total' }
    of = total
  }
  return { count, dueOn: due, href, kind, oldestAt: since, total: of }
}

/**
 * Reads an answer, `{ "cards": [ … ] }`, as the contract keeps it: every field it does not know
 * dropped, every card that fails it left out and named.
 *
 * @param text The body, already cut at `ANSWER_BYTE_LIMIT`.
 * @param source The source that answered, whose kinds it may give.
 * @param origin The source's configured origin, the only one its links may lead to.
 */
export function readAnswer(text: string, source: Source, origin: string): ReadAnswer {
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return { ok: false, reason: 'not JSON' }
  }
  if (
    typeof body !== 'object' ||
    body === null ||
    !Array.isArray((body as { cards?: unknown }).cards)
  ) {
    return { ok: false, reason: 'no list of cards' }
  }
  let raw = (body as { cards: unknown[] }).cards
  if (raw.length > MAX_CARDS) return { ok: false, reason: `more than ${MAX_CARDS} cards` }

  let cards: SourceCard[] = []
  let dropped: string[] = []
  for (let item of raw) {
    let card = readCard(item, source, origin)
    if ('field' in card) dropped.push(card.field)
    else cards.push(card)
  }
  return { cards, dropped, ok: true }
}

/** The cards as they are stored, which `readAnswer` reads back. */
export function writeCards(cards: readonly SourceCard[]): string {
  return JSON.stringify({
    cards: cards.map((card) => ({
      count: card.count,
      ...(card.dueOn === null ? {} : { dueOn: card.dueOn.toString() }),
      href: card.href,
      kind: card.kind,
      ...(card.oldestAt === null ? {} : { oldestAt: card.oldestAt.toString() }),
      ...(card.total === null ? {} : { total: card.total }),
    })),
  })
}
