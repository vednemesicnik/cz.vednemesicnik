import { longDay, wallTime } from '../../domain/time.ts'

/** `úterý 1. prosince, 18:00–19:30`: a date with its window, as a sentence names it. */
export function dateWindow(start: Temporal.PlainDateTime, end: Temporal.PlainDateTime): string {
  return `${longDay(start.toPlainDate())}, ${wallTime(start)}–${wallTime(end)}`
}
