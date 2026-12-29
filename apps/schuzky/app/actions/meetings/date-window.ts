import { longDay, wallTime } from '../../domain/time.ts'

/** `úterý 1. prosince, 18:00–19:30`: a date with its window, as a sentence names it. */
export function dateWindow(start: Temporal.PlainDateTime, end: Temporal.PlainDateTime): string {
  return `${longDay(start.toPlainDate())}, ${wallTime(start)}–${wallTime(end)}`
}

/* A browser may break a line after a dash, and this character forbids it. */
const WORD_JOINER = '\u2060'

/**
 * `úterý 1. prosince 2026, 18:00–19:30`: the meeting's one date, on a page (`14e`, `14v`, `14z`),
 * its hours never parted (`32b`).
 */
export function datedWindow({
  endsAt,
  startsAt,
}: {
  endsAt: Temporal.PlainDateTime
  startsAt: Temporal.PlainDateTime
}): string {
  return `${longDay(startsAt.toPlainDate())} ${startsAt.year}, ${wallTime(startsAt)}–${WORD_JOINER}${wallTime(endsAt)}`
}
