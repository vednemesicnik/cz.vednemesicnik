/** The longest reason the applicant is sent (`20e`), as the schema allows it. */
export const REASON_MAX_LENGTH = 1000

export type ReasonProblem = 'long' | 'missing'

export type DeclineForm = {
  errors: { reason?: ReasonProblem }
  values: { reason: string }
}

/**
 * Reads _Zamítnout žádost_ (`20e`): the reason trimmed, with its line breaks as the applicant
 * will see them, so the limit counts what the administrator sees. Over the limit it stays whole
 * in the field, to be shortened there.
 */
export function parseDeclineForm(form: FormData): DeclineForm {
  let reason = text(form, 'reason').replaceAll('\r\n', '\n')
  let values = { reason }
  if (reason === '') return { errors: { reason: 'missing' }, values }
  if (reason.length > REASON_MAX_LENGTH) return { errors: { reason: 'long' }, values }
  return { errors: {}, values }
}

function text(form: FormData, name: string): string {
  let value = form.get(name)
  return typeof value === 'string' ? value.trim() : ''
}
