import { formatPlainDate } from '@vednemesicnik/server-kit/prague-time.ts'

import { deletionDay } from './retention.ts'

/** The day a closed board is deleted with its tasks: `30. 6. 2029`. */
export function deletionDate(closedAt: Temporal.Instant): string {
  return formatPlainDate(deletionDay(closedAt))
}
