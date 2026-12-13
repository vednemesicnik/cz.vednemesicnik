import { atClock } from '@vednemesicnik/ui/public/typography.ts'

/** The current instant; the one place the app asks the clock, so a test can stand in for it. */
export function now(): Temporal.Instant {
  return Temporal.Now.instant()
}

/* `2026-12-09T08:12:00.000Z` and back: the kit's, as every Remix app writes an instant. */
export { parseStamp, stamp } from '@vednemesicnik/server-kit/stamp.ts'

/* The association's clock, whatever the server's. */
const TIME_ZONE = 'Europe/Prague'

function inPrague(instant: Temporal.Instant): Temporal.ZonedDateTime {
  return instant.toZonedDateTimeISO(TIME_ZONE)
}

/** `21:40`, as the screens write a time. */
export function clockTime(instant: Temporal.Instant): string {
  let time = inPrague(instant)
  return `${time.hour}:${String(time.minute).padStart(2, '0')}`
}

/** `ve 14:38`, `v 9:12`: the time with its preposition, as Publikace writes it (`atClock`). */
export function atTime(instant: Temporal.Instant): string {
  return atClock(inPrague(instant).hour, clockTime(instant))
}

/** `1. 12. 2026`, as the screens write a date; a month is never a word. */
export function calendarDate(instant: Temporal.Instant): string {
  return calendarDay(inPrague(instant).toPlainDate())
}

/** `1. 12. 2026`: a Prague day as `calendarDate` writes it. */
export function calendarDay(date: Temporal.PlainDate): string {
  return `${date.day}. ${date.month}. ${date.year}`
}

/** The Prague calendar day `instant` falls on. */
export function pragueDate(instant: Temporal.Instant): Temporal.PlainDate {
  return inPrague(instant).toPlainDate()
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

/** `út 1. 12.`, a date in a column's narrow head (`13a`). */
export function shortDay(date: Temporal.PlainDate): string {
  return `${date.toLocaleString('cs', { weekday: 'short' })} ${date.day}. ${date.month}.`
}

/** `úterý 1. prosince`, as the deadline's error names the first date (`12a`). */
export function longDay(date: Temporal.PlainDate): string {
  return date.toLocaleString('cs', { day: 'numeric', month: 'long', weekday: 'long' })
}

/* The day of the week after _do_, in the genitive, which `Intl` does not give. */
const WEEKDAY_GENITIVE = ['pondělí', 'úterý', 'středy', 'čtvrtka', 'pátku', 'soboty', 'neděle']

/** `pátku 27. listopadu`, the last day of voting after _do_ (`13a`). */
export function untilDay(date: Temporal.PlainDate): string {
  return `${WEEKDAY_GENITIVE[date.dayOfWeek - 1]} ${date.toLocaleString('cs', { day: 'numeric', month: 'long' })}`
}

/* The day of the week after _v_ or _ve_, in the accusative, with the preposition it takes. */
const WEEKDAY_ON = [
  'v pondělí',
  'v úterý',
  've středu',
  've čtvrtek',
  'v pátek',
  'v sobotu',
  'v neděli',
]

/** `ve středu 2. prosince`: when something can happen next, the day in words (`14i`, `14j`). */
export function onDay(date: Temporal.PlainDate): string {
  return `${WEEKDAY_ON[date.dayOfWeek - 1]} ${date.toLocaleString('cs', { day: 'numeric', month: 'long' })}`
}

/** _dnes_, _včera_, or the date, as the access list says when somebody last signed in (`16a`). */
export function dayOf(instant: Temporal.Instant, today: Temporal.Instant): string {
  let day = inPrague(instant).toPlainDate()
  let current = inPrague(today).toPlainDate()

  if (day.equals(current)) return 'dnes'
  if (day.equals(current.subtract({ days: 1 }))) return 'včera'
  return calendarDate(instant)
}
