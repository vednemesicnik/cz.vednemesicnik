/**
 * What the koncept's head says about the last write — `Uloženo 14:22` while it is still today,
 * `Uloženo 18. 9. 23:55` once it is not (`5e`).
 *
 * Its own module rather than a pair of lines inside the island, because the island cannot be
 * imported without a browser and this is the half worth a test: the day it draws and the padding
 * it refuses are both decisions, and both are invisible from the outside for most of a day.
 */

/**
 * The clock alone, and **`9:05` rather than `09:05`** — `5e` writes the time *„podle cs-CZ"* and
 * that is what cs-CZ does.
 *
 * `hour: 'numeric'` is load-bearing, and `'2-digit'` is the trap it avoids. The two spellings
 * agree everywhere except here: `Temporal.PlainDateTime.toLocaleString` lets the Czech pattern
 * decline the padding, so `formatTime` in `domain/dates.ts` asks for `'2-digit'` and is answered
 * `9:05`, while `Intl.DateTimeFormat` over a `Date` — the only shape the browser has, since that
 * module is out of its reach — pads it to `09:05`. Asking for `'numeric'` gets the one answer out
 * of both.
 */
const CLOCK = new Intl.DateTimeFormat('cs-CZ', { hour: 'numeric', minute: '2-digit' })

/**
 * The same clock with the day in front of it, for a write the reader would otherwise place today.
 *
 * Day and month, **never the year** — *„rok se nepíše ani po půlnoci Silvestra"* (`5e`). A sitting
 * that spans a new year is the same sitting, and the year would be the one part of the value
 * nobody is in doubt about.
 */
const CLOCK_WITH_DAY = new Intl.DateTimeFormat('cs-CZ', {
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  month: 'numeric',
})

function isSameDay(left: Date, right: Date): boolean {
  return (
    left.getDate() === right.getDate() &&
    left.getMonth() === right.getMonth() &&
    left.getFullYear() === right.getFullYear()
  )
}

/**
 * The readout, from the instant the write answered with and the moment it is being read at.
 *
 * `now` is a parameter rather than a call inside, because the whole decision is a comparison
 * between two moments and a function that fetches one of them itself can only be tested by
 * moving the clock.
 *
 * The date arrives by the calendar rather than by elapsed time: a write at 23:55 read at 0:10 is
 * *yesterday* after fifteen minutes, and one at 0:10 read at 23:55 is still today after
 * twenty-three hours. That is what the reader is actually unsure about — *„v 0:10 už Uloženo
 * 23:55 neříká, kterého dne zápis byl"*.
 */
export function savedLabel(savedAt: string, now: Date): string {
  let written = new Date(savedAt)
  let time = isSameDay(written, now) ? CLOCK.format(written) : CLOCK_WITH_DAY.format(written)

  return `Uloženo ${time}`
}

/**
 * How long until the readout could start lying, which is the next local midnight.
 *
 * `setHours(24, …)` rather than a day's worth of milliseconds: the answer is a calendar
 * boundary, and on the two nights a year the clock moves it is not 24 hours away.
 */
export function msUntilMidnight(now: Date): number {
  let midnight = new Date(now)
  midnight.setHours(24, 0, 0, 0)

  return midnight.getTime() - now.getTime()
}
