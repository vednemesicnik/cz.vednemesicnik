import { formatPlainDate, inPrague } from '@vednemesicnik/server-kit/prague-time.ts'

/** How long a closed board stays to be read before it is deleted with its tasks. */
export const CLOSED_BOARD_KEPT_FOR = Temporal.Duration.from({ years: 3 })

/** The day a closed board is deleted, on the Prague calendar. */
export function deletionDay(closedAt: Temporal.Instant): Temporal.PlainDate {
  return inPrague(closedAt).toPlainDate().add(CLOSED_BOARD_KEPT_FOR)
}

/** `30. 6. 2029`. */
export function deletionDate(closedAt: Temporal.Instant): string {
  return formatPlainDate(deletionDay(closedAt))
}
