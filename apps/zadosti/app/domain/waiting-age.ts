import { pragueDate } from './time.ts'

/** `dnes`, `1 den`, `2 dny`, `5 dní`: how long a request has waited, in days of the calendar. */
export function waitingAge(since: Temporal.Instant, at: Temporal.Instant): string {
  let { days } = Temporal.PlainDate.from(pragueDate(since)).until(pragueDate(at))
  if (days <= 0) return 'dnes'
  if (days === 1) return '1 den'
  return days < 5 ? `${days} dny` : `${days} dní`
}
