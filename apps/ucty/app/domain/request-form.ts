import { emailDomain, normalizeEmail } from './email.ts'

/**
 * The applicant's form (`10a`) as the app reads it: what was typed, checked against the limits
 * of product § Limits before anything is stored.
 */

export const NAME_MAX_LENGTH = 60
export const MESSAGE_MAX_LENGTH = 1000
/* The longest address a mail server accepts in a path (RFC 5321). */
export const EMAIL_MAX_LENGTH = 254

export const REQUEST_KINDS = ['member', 'editor_in_chief'] as const

export type RequestKind = (typeof REQUEST_KINDS)[number]

/** The form's values, trimmed; `email` as typed, so a re-drawn form shows it unchanged. */
export type RequestFormValues = {
  email: string
  firstName: string
  kind: RequestKind
  lastName: string
  message: string
}

/** What is wrong with a field a person can mend; the page words it. */
export type FieldProblem = 'association' | 'format' | 'missing'

export type FieldErrors = Partial<Record<'email' | 'firstName' | 'lastName', FieldProblem>>

export type ParsedRequestForm =
  /** A field over its limit or a kind that is not offered: only a forged form sends either. */
  { refused: true } | { errors: FieldErrors; refused: false; values: RequestFormValues }

/**
 * Reads the form. `domain` is the association's: a code is never sent to an address on it,
 * since whoever has one already has an account (`10a`).
 */
export function parseRequestForm(form: FormData, domain: string): ParsedRequestForm {
  let firstName = text(form, 'firstName')
  let lastName = text(form, 'lastName')
  let email = text(form, 'email')
  let message = text(form, 'message')
  let kind = REQUEST_KINDS.find((each) => each === form.get('kind'))

  if (
    kind === undefined ||
    firstName.length > NAME_MAX_LENGTH ||
    lastName.length > NAME_MAX_LENGTH ||
    email.length > EMAIL_MAX_LENGTH ||
    message.length > MESSAGE_MAX_LENGTH
  ) {
    return { refused: true }
  }

  let errors: FieldErrors = {}
  if (firstName === '') errors.firstName = 'missing'
  if (lastName === '') errors.lastName = 'missing'
  if (email === '') errors.email = 'missing'
  else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errors.email = 'format'
  else if (domain !== '' && emailDomain(email) === domain) errors.email = 'association'

  return { errors, refused: false, values: { email, firstName, kind, lastName, message } }
}

/** The contact address as the app stores and compares it. */
export function contactEmail(values: RequestFormValues): string {
  return normalizeEmail(values.email)
}

export function hasErrors(errors: FieldErrors): boolean {
  return Object.keys(errors).length > 0
}

function text(form: FormData, name: string): string {
  let value = form.get(name)
  return typeof value === 'string' ? value.trim() : ''
}
