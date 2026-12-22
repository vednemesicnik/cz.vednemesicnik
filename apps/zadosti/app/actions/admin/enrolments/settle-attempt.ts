import { ENVELOPE_WINDOW } from '@vednemesicnik/server-kit/signed-envelope.server.ts'

import type { EnrolmentStore } from '../../../data/enrolments.server.ts'
import { now } from '../../../domain/time.ts'
import type { WaitingEnrolment } from './waiting-enrolment.ts'

/*
 * How long an acceptance nobody confirmed may still land after it was sent: Publikace takes a
 * signed call this long, and the minute is for the two clocks.
 */
const ATTEMPT_LIFETIME = ENVELOPE_WINDOW.add({ minutes: 1 })

/**
 * Called once the roster says it has no acceptance of the enrolment. An attempt that can no longer
 * land is settled by that, so its mark goes; a younger one keeps it.
 *
 * @returns From when the attempt can no longer land, or `null` when none is on its way. It is the
 *   next whole minute, since the dialogs show it without seconds and trying again at the time shown
 *   has to work.
 */
export async function settleAttempt(
  enrolments: Pick<EnrolmentStore, 'clearAttempt'>,
  { enrolment: { attemptedAt }, id }: WaitingEnrolment,
): Promise<Temporal.Instant | null> {
  if (attemptedAt === null) return null
  let landsUntil = attemptedAt
    .add(ATTEMPT_LIFETIME)
    .round({ roundingMode: 'ceil', smallestUnit: 'minute' })
  if (Temporal.Instant.compare(landsUntil, now()) > 0) return landsUntil
  await enrolments.clearAttempt(id, attemptedAt)
  return null
}
