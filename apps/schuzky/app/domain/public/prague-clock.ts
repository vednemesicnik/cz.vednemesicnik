/*
 * The association's clock as the browsers of `.browserslistrc` can read it, without `Temporal`.
 * The server's own times are in `time.ts`.
 */

/** The association's clock, whatever the server's or the browser's. */
export const TIME_ZONE = 'Europe/Prague'

/* Swedish writes a time as `2026-12-13 18:05`, which sorts as text. */
const WALL_CLOCK = new Intl.DateTimeFormat('sv-SE', {
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
  minute: '2-digit',
  month: '2-digit',
  timeZone: TIME_ZONE,
  year: 'numeric',
})

/**
 * Whether a start as a date row holds it has come.
 *
 * @param start - `2026-12-13` and `18:05`, both filled in.
 * @param at - Milliseconds since the epoch.
 */
export function hasStartCome(start: { day: string; time: string }, at: number): boolean {
  return `${start.day} ${start.time}` <= WALL_CLOCK.format(at)
}
