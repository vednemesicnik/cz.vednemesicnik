import { inPrague, TIME_ZONE } from '@vednemesicnik/server-kit/prague-time.ts'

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

/** Today in Prague. */
export function today(): Temporal.PlainDate {
  return Temporal.Now.plainDateISO(TIME_ZONE)
}

/**
 * The current moment to the millisecond, which is what the database keeps, so a record an act
 * returns equals the one read back later.
 */
export function now(): Temporal.Instant {
  return Temporal.Instant.fromEpochMilliseconds(Date.now())
}

/**
 * The day an instant falls on in Prague. What happened is kept as an instant, and a screen that
 * tells only its day asks here.
 */
export function dayOf(instant: Temporal.Instant): Temporal.PlainDate {
  return inPrague(instant).toPlainDate()
}

/**
 * Parses what `<input type="date">` submits (`yyyy-MM-dd`), or `null` if it is not
 * a real date. `Temporal.PlainDate.from` rejects 2026-02-30 with a `RangeError`
 * instead of rolling it over into March, which is what `new Date` would do. Its other spellings,
 * a year of six digits among them, are no day anybody invoices for.
 */
export function parseIsoDate(value: string): Temporal.PlainDate | null {
  let text = String(value ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null
  try {
    return Temporal.PlainDate.from(text, { overflow: 'reject' })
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
