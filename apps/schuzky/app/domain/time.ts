import { inPrague } from '@vednemesicnik/server-kit/prague-time.ts'

import { TIME_ZONE } from './public/prague-clock.ts'

/** The current instant; the one place the app asks the clock, so a test can stand in for it. */
export function now(): Temporal.Instant {
  return Temporal.Now.instant()
}

/* `2026-12-09T08:12:00.000Z` and back: the kit's, as every Remix app writes an instant. */
export { parseStamp, stamp } from '@vednemesicnik/server-kit/stamp.ts'

/*
 * The times and dates every Remix app's screens write alike: `clockTime` (`21:40`), `atTime`
 * (`ve 14:38`), `calendarDate` (`1. 12. 2026`) and `dayOf` (_dnes_, _včera_ or the date).
 */
export {
  atTime,
  clockTime,
  formatDate as calendarDate,
  formatDay as dayOf,
} from '@vednemesicnik/server-kit/prague-time.ts'

/** `1. 12. 2026`: a Prague day as `calendarDate` writes it. */
export function calendarDay(date: Temporal.PlainDate): string {
  return `${date.day}. ${date.month}. ${date.year}`
}

/** The Prague calendar day `instant` falls on. */
export function pragueDate(instant: Temporal.Instant): Temporal.PlainDate {
  return inPrague(instant).toPlainDate()
}

/** What the clock in Prague shows at `instant`. */
export function pragueWallClock(instant: Temporal.Instant): Temporal.PlainDateTime {
  return inPrague(instant).toPlainDateTime()
}

/** The Prague calendar month `instant` falls in. */
export function pragueMonth(instant: Temporal.Instant): Temporal.PlainYearMonth {
  return pragueDate(instant).toPlainYearMonth()
}

/**
 * The instant a Prague day began: the daily caps of `security.md` § The app as a mailer count
 * from it.
 */
export function startOfPragueDay(instant: Temporal.Instant): Temporal.Instant {
  return inPrague(instant).startOfDay().toInstant()
}

/** The instant a proposed start on the Prague wall clock happens. */
export function pragueInstant(start: Temporal.PlainDateTime): Temporal.Instant {
  return start.toZonedDateTime(TIME_ZONE, { disambiguation: 'compatible' }).toInstant()
}

/**
 * A wall-clock time as it can happen in Prague. A time the spring change skips (02:30 on the last
 * Sunday of March) moves forward by the gap, as Temporal's `compatible` resolves it, so no slot
 * is ever stored at a time that does not exist; any other time is itself.
 */
export function happeningWallClock(start: Temporal.PlainDateTime): Temporal.PlainDateTime {
  return start.toZonedDateTime(TIME_ZONE, { disambiguation: 'compatible' }).toPlainDateTime()
}

/** `18:00`: a time on the wall clock, as a proposed date gives it. */
export function wallTime(time: Temporal.PlainDateTime | Temporal.PlainTime): string {
  return `${time.hour}:${String(time.minute).padStart(2, '0')}`
}

/** `18:00–19:30`: a proposed date's start and end on the wall clock. */
export function timeRange(start: Temporal.PlainDateTime, minutes: number): string {
  return `${wallTime(start)}–${wallTime(start.add({ minutes }))}`
}

/** `SEČ` or `SELČ`: the Prague clock's name on the day of `start`, for a reader who may be abroad. */
export function zoneName(start: Temporal.PlainDateTime): string {
  let { offset } = start.toZonedDateTime(TIME_ZONE, { disambiguation: 'compatible' })
  return offset === '+02:00' ? 'SELČ' : 'SEČ'
}

/** The zone all of `starts` are in, or `null` when they lie on both sides of a clock change (`13k`). */
export function sharedZoneName(starts: readonly Temporal.PlainDateTime[]): string | null {
  let names = new Set(starts.map(zoneName))
  let [name] = names
  return names.size === 1 && name !== undefined ? name : null
}

/** `út 1. 12.`, a date in a column's narrow head (`13a`). */
export function shortDay(date: Temporal.PlainDate): string {
  return `${date.toLocaleString('cs', { weekday: 'short' })} ${date.day}. ${date.month}.`
}

/** `út 1. prosince`, a date in a line of an e-mail. */
export function lineDay(date: Temporal.PlainDate): string {
  return date.toLocaleString('cs', { day: 'numeric', month: 'long', weekday: 'short' })
}

/** `úterý 1. prosince`, as the deadline's error names the first date (`12a`). */
export function longDay(date: Temporal.PlainDate): string {
  return date.toLocaleString('cs', { day: 'numeric', month: 'long', weekday: 'long' })
}

/* The day of the week after _do_, in the genitive, which `Intl` does not give. */
const WEEKDAY_GENITIVE = ['pondělí', 'úterý', 'středy', 'čtvrtka', 'pátku', 'soboty', 'neděle']

/**
 * `pátku 27. listopadu včetně`, the last day of voting after _do_ (`13a`). Voting runs the whole of
 * it, which the date alone leaves open (copy thread `7obbsfp7`).
 */
export function untilDay(date: Temporal.PlainDate): string {
  return `${WEEKDAY_GENITIVE[date.dayOfWeek - 1]} ${date.toLocaleString('cs', { day: 'numeric', month: 'long' })} včetně`
}

const WEEKDAY_ACCUSATIVE = ['pondělí', 'úterý', 'středu', 'čtvrtek', 'pátek', 'sobotu', 'neděli']

/** `středu 16. prosince`, the day something is planned _na_ (`cancellation-warning`). */
export function forDay(date: Temporal.PlainDate): string {
  return `${WEEKDAY_ACCUSATIVE[date.dayOfWeek - 1]} ${date.toLocaleString('cs', { day: 'numeric', month: 'long' })}`
}

/* Wednesday and Thursday take _ve_, every other day _v_. */
const VE_DAYS: readonly number[] = [3, 4]

/** `ve středu 2. prosince`: when something can happen next, the day in words (`14i`, `14j`). */
export function onDay(date: Temporal.PlainDate): string {
  return `${VE_DAYS.includes(date.dayOfWeek) ? 've' : 'v'} ${forDay(date)}`
}
