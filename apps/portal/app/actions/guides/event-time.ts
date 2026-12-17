import { clockTime } from '@vednemesicnik/server-kit/prague-time.ts'

import { calendarDate } from '../../domain/time.ts'

/** When something happened to a guide, in Prague: _1. 12. 2026 14:02_ (`12b`). */
export function eventTime(at: Temporal.Instant): string {
  return `${calendarDate(at)} ${clockTime(at)}`
}
