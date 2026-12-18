import { clockTime } from '@vednemesicnik/server-kit/prague-time.ts'
import { atClock } from '@vednemesicnik/ui/public/typography.ts'

import { calendarDate } from '../../domain/time.ts'

/** When something happened to a guide, in Prague: _1. 12. 2026 ve 14:02_ (`12b`, `13c`). */
export function eventTime(at: Temporal.Instant): string {
  let clock = clockTime(at)
  return `${calendarDate(at)} ${atClock(Number(clock.split(':')[0]), clock)}`
}
