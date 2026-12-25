import { formText } from './form-text.ts'

/** The one field of _Zapsat přijetí_ (`23e`). _Dokončit přijetí_ sends none (`23g`). */
export const DECIDED_ON_FIELD = 'decidedOn'

export type DecidedOnProblem =
  /** Before the application was sent. */
  | 'early'
  /** After today. */
  | 'late'
  /** Empty, or no day at all. */
  | 'missing'

/** The days the assembly's decision may have, both included. */
export type DecisionDays = {
  /** The day the application was sent. */
  first: Temporal.PlainDate
  /** Today on the association's clock. */
  last: Temporal.PlainDate
}

export type AdmissionForm = {
  errors: { decidedOn?: DecidedOnProblem }
  values: { decidedOn: string }
}

export type AdmissionReading =
  | { decidedOn: Temporal.PlainDate; form: AdmissionForm; ok: true }
  | { form: AdmissionForm; ok: false }

export const EMPTY_ADMISSION_FORM: AdmissionForm = { errors: {}, values: { decidedOn: '' } }

const DAY = /^\d{4}-\d{2}-\d{2}$/

function dayOf(typed: string): Temporal.PlainDate | null {
  if (!DAY.test(typed)) return null
  try {
    return Temporal.PlainDate.from(typed)
  } catch {
    return null
  }
}

/** Reads the day of the general assembly's decision, as a date field sends it. */
export function readAdmissionForm(form: FormData, days: DecisionDays): AdmissionReading {
  let values = { decidedOn: formText(form, DECIDED_ON_FIELD) }
  let refused = (decidedOn: DecidedOnProblem): AdmissionReading => ({
    form: { errors: { decidedOn }, values },
    ok: false,
  })
  let day = dayOf(values.decidedOn)
  if (day === null) return refused('missing')
  if (Temporal.PlainDate.compare(day, days.first) < 0) return refused('early')
  if (Temporal.PlainDate.compare(day, days.last) > 0) return refused('late')
  return { decidedOn: day, form: { errors: {}, values }, ok: true }
}
