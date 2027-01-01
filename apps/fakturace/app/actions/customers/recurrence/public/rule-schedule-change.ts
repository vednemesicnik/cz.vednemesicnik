import type { MarkValues } from '../../../../domain/public/recurrence-marks.ts'

/** The band over the form's buttons. */
export type ScheduleCallout = {
  isWarning: boolean
  sentences: string[]
  title: string
}

/** The next invoice, which the descriptions with marks are shown for. */
export type ScheduleSample = { day: string; marks: MarkValues }

/** What the server reads off the fields the dates hang on. */
export type RuleSchedule = { callout: ScheduleCallout; sample: ScheduleSample | null }

/**
 * Dispatched on the form as a `CustomEvent<ScheduleSample | null>` once its dates have moved, so the
 * items show their marks for the new one.
 */
export const SAMPLE_CHANGE_EVENT = 'fakturace:sample-change'
