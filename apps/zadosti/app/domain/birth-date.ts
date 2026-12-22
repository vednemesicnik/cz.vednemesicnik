/**
 * A date of birth as a donor writes it into one field: `14. 5. 1990`, with the month as a word, or
 * `1990-05-14`, which a browser fills in for `autocomplete="bday"`.
 */

export type BirthDateProblem =
  /** No such day in the calendar. */
  | 'calendar'
  /** Empty, or not a date the app can read. */
  | 'format'
  /** In the future, or longer ago than anybody lives. */
  | 'year'

export type BirthDateReading =
  | { date: Temporal.PlainDate; ok: true }
  | { ok: false; problem: BirthDateProblem }

const NUMBERS = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})$/
const WORDS = /^(\d{1,2})\.?\s*(\p{L}+)\s+(\d{4})$/u
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/

/* The genitive a date is written in, then the nominative. */
const MONTHS: readonly (readonly string[])[] = [
  ['ledna', 'leden'],
  ['února', 'únor'],
  ['března', 'březen'],
  ['dubna', 'duben'],
  ['května', 'květen'],
  ['června', 'červen'],
  ['července', 'červenec'],
  ['srpna', 'srpen'],
  ['září'],
  ['října', 'říjen'],
  ['listopadu', 'listopad'],
  ['prosince', 'prosinec'],
]

const EARLIEST_YEAR = 1900

/** @param today The day on the association's clock, after which nobody was born yet. */
export function readBirthDate(typed: string, today: Temporal.PlainDate): BirthDateReading {
  let parts = partsOf(typed.trim().normalize('NFC'))
  if (parts === null) return { ok: false, problem: 'format' }
  let date: Temporal.PlainDate
  try {
    date = Temporal.PlainDate.from(parts, { overflow: 'reject' })
  } catch {
    return { ok: false, problem: 'calendar' }
  }
  let isFuture = Temporal.PlainDate.compare(date, today) > 0
  return isFuture || date.year < EARLIEST_YEAR ? { ok: false, problem: 'year' } : { date, ok: true }
}

/** `14. 5. 1990`, from the date as it is stored. */
export function shownBirthDate(stored: string): string {
  let date = Temporal.PlainDate.from(stored)
  return `${date.day}. ${date.month}. ${date.year}`
}

function partsOf(typed: string): { day: number; month: number; year: number } | null {
  let numbers = NUMBERS.exec(typed)
  if (numbers !== null) return dateParts(numbers[1], numbers[2], numbers[3])
  let iso = ISO.exec(typed)
  if (iso !== null) return dateParts(iso[3], iso[2], iso[1])
  let words = WORDS.exec(typed)
  if (words === null) return null
  let named = words[2]!.toLowerCase()
  let month = MONTHS.findIndex((names) => names.includes(named)) + 1
  return month === 0 ? null : dateParts(words[1], String(month), words[3])
}

function dateParts(day: string | undefined, month: string | undefined, year: string | undefined) {
  return { day: Number(day), month: Number(month), year: Number(year) }
}
