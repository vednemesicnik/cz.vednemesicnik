import type { DecisionDays } from '../../../domain/admission-form.ts'
import { now, pragueDate } from '../../../domain/time.ts'

/** The days the assembly may have decided on an application sent at `sentAt`, as of now. */
export function decisionDays(sentAt: Temporal.Instant): DecisionDays {
  return {
    first: Temporal.PlainDate.from(pragueDate(sentAt)),
    last: Temporal.PlainDate.from(pragueDate(now())),
  }
}
