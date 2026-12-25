import { pragueDate } from './time.ts'

/**
 * The last day an admission of an application for membership can be recorded, 12 calendar months
 * after it was sent on the association's clock (product decision 18). The application is deleted
 * only once that day has passed.
 */
export function admissionDeadline(sentAt: Temporal.Instant): Temporal.PlainDate {
  return Temporal.PlainDate.from(pragueDate(sentAt)).add({ months: 12 })
}
