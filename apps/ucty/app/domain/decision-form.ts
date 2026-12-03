import { emailDomain, normalizeEmail } from './email.ts'
import { EMAIL_MAX_LENGTH } from './request-form.ts'

/** The longest reason the applicant is sent (`20e`), as the schema allows it. */
export const REASON_MAX_LENGTH = 1000

/** What is wrong with the created address (`20d`), one at a time in this order. */
export type AddressProblem = 'domain' | 'format' | 'long' | 'missing'

export type DoneForm = {
  errors: { createdAddress?: AddressProblem }
  values: { createdAddress: string }
}

export type ReasonProblem = 'long' | 'missing'

export type DeclineForm = {
  errors: { reason?: ReasonProblem }
  values: { reason: string }
}

/**
 * Reads _Označit jako založené_ (`20d`): the address trimmed and lower-cased, as the app stores
 * addresses. It must have a part before one `@`, no space, and the association's domain; the app
 * cannot tell whether Google has it (decision 4). A long one is a problem to mend, not a forged
 * form: the field has no `maxlength`.
 */
export function parseDoneForm(form: FormData, domain: string): DoneForm {
  let createdAddress = normalizeEmail(text(form, 'createdAddress'))
  let values = { createdAddress }
  if (createdAddress === '') return { errors: { createdAddress: 'missing' }, values }
  if (createdAddress.length > EMAIL_MAX_LENGTH)
    return { errors: { createdAddress: 'long' }, values }
  if (!/^[^@\s]+@[^@\s]*$/.test(createdAddress)) {
    return { errors: { createdAddress: 'format' }, values }
  }
  if (emailDomain(createdAddress) !== domain)
    return { errors: { createdAddress: 'domain' }, values }
  return { errors: {}, values }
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
