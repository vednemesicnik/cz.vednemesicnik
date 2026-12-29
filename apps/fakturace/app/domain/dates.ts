/**
 * Invoice dates.
 *
 * An invoice date is a **calendar day**, not an instant, so it is a
 * `Temporal.PlainDate` — no clock, no timezone, no offset. That is not a
 * convenience: it removes the entire class of bug the Apps Script version has to
 * defend against by anchoring every date at 12:00 local time so a DST shift cannot
 * slide it into the neighbouring day. With `PlainDate` there is no time to shift.
 *
 * `Temporal` is native in Node 24+, so nothing here needs a date library, and the
 * only formatting decision left is human vs. machine:
 *   - human   → `Intl`, cs-CZ, "5. 8. 2026"
 *   - machine → `toString()`, which is ISO `yyyy-MM-dd`, exactly what
 *               `<input type="date">` reads and writes
 */

/** The timezone that decides what "today" means, regardless of where the server runs. */
export const TIMEZONE = 'Europe/Prague'

/** Today in Prague. */
export function today(): Temporal.PlainDate {
  return Temporal.Now.plainDateISO(TIMEZONE)
}

/**
 * Now in Prague, to the minute.
 *
 * The document history is the one thing in this app that needs a clock: "upravena
 * 28. 7. 2026, 14:28" has to distinguish two edits on the same afternoon, which a
 * `PlainDate` cannot. Everything else about an invoice is a calendar day — see the
 * note at the top of this file for why that matters.
 */
export function now(): Temporal.PlainDateTime {
  return Temporal.Now.plainDateTimeISO(TIMEZONE).round({ smallestUnit: 'minute' })
}

/**
 * The clock of a moment, "14:28" — never the date with it.
 *
 * The two halves are formatted apart on purpose, and the comma below is the reason:
 * asking `toLocaleString` for a date *and* a time returns them already joined by the
 * locale's own separator, so writing a comma of our own would eventually produce
 * "15. 8. 2026,, 14:28" if CLDR ever gained one. Composing from parts means that
 * separator is never used at all.
 */
function clock(value: Temporal.PlainDateTime): string {
  return value.toLocaleString('cs-CZ', { hour: '2-digit', minute: '2-digit' })
}

/**
 * "28. 7. 2026, 14:28" — a history entry's timestamp.
 *
 * **The comma is ours, and it is not a departure from Czech but from CLDR's record of
 * it.** `cs` separates the date from the time with a plain space, which is the same
 * character the Czech date already uses inside itself — "15. 8. 2026 19:05" is four
 * groups of digits and three identical gaps, so the eye has to find the colon to learn
 * where the date ended. CLDR gives the comma to `en-GB`, whose date is one unbroken
 * block and needs it least. Decided 17. 8. 2026 against ČSN 01 6910, which separates a
 * time from a date with a comma; the drawings have printed it that way throughout.
 */
export function formatDateTime(value: Temporal.PlainDateTime): string {
  return `${formatDate(value.toPlainDate())}, ${clock(value)}`
}

/** What Prague's clock showed at an RFC 3339 instant. Throws for a text that is not one. */
export function pragueTimeOf(instant: string): Temporal.PlainDateTime {
  return Temporal.Instant.from(instant).toZonedDateTimeISO(TIMEZONE).toPlainDateTime()
}

/**
 * "3. 8. 2026, 3:00" from an RFC 3339 instant, or null when it is not one.
 *
 * The one place this app is handed a moment rather than a calendar day: Drive reports
 * when a backup landed, in UTC, and the person reading it is in Prague. Everything else
 * here is deliberately timezone-free — see the note at the top.
 */
export function formatInstant(value: string): string | null {
  try {
    return formatDateTime(pragueTimeOf(value))
  } catch {
    return null
  }
}

/**
 * Whole hours from an RFC 3339 instant until now, or null when it cannot be read.
 *
 * Negative when the instant is in the future, which is a real possibility with a clock
 * that is not ours: the caller decides whether that means "just now" or "not to be
 * trusted".
 */
export function hoursSinceInstant(value: string): number | null {
  try {
    return Temporal.Instant.from(value).until(Temporal.Now.instant(), { largestUnit: 'hour' }).hours
  } catch {
    return null
  }
}

/**
 * Parses what `<input type="date">` submits (`yyyy-MM-dd`), or `null` if it is not
 * a real date. `Temporal.PlainDate.from` rejects 2026-02-30 with a `RangeError`
 * instead of rolling it over into March, which is what `new Date` would do.
 */
export function parseIsoDate(value: string): Temporal.PlainDate | null {
  try {
    return Temporal.PlainDate.from(String(value ?? '').trim(), { overflow: 'reject' })
  } catch {
    return null
  }
}

/** `yyyyMMdd`, the `DT:` field of a SPAYD payment string. */
export function toCompactDate(date: Temporal.PlainDate): string {
  return date.toString().replace(/-/g, '')
}

/**
 * Human-readable cs-CZ date, e.g. "5. 8. 2026".
 *
 * `PlainDate.toLocaleString` rather than a shared `Intl.DateTimeFormat`: the
 * formatter's `format()` accepts a `Temporal` object at runtime, but TypeScript's
 * `Intl` typings still only admit `number | Date`. Going through the date's own
 * method keeps this type-safe without a cast, and the engine caches the underlying
 * formatter anyway.
 */
export function formatDate(date: Temporal.PlainDate): string {
  return date.toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' })
}

/** Whole days from `from` to `to`; negative when `to` is earlier. */
export function daysBetween(from: Temporal.PlainDate, to: Temporal.PlainDate): number {
  return from.until(to, { largestUnit: 'day' }).days
}
