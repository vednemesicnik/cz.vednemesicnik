import { emailDomain, normalizeEmail } from './email.ts'

/**
 * The applicant's form (`10a`) as the app reads it: what was typed, checked against the limits
 * of product § Limits before anything is stored.
 */

export const NAME_MAX_LENGTH = 60
export const MESSAGE_MAX_LENGTH = 1000
/* The longest address a mail server accepts in a path (RFC 5321). */
export const EMAIL_MAX_LENGTH = 254

/* What the form's stamp is signed for (`@vednemesicnik/server-kit/form-stamp.server.ts`), so no
   other form's stamp passes here. */
export const FORM_STAMP_PURPOSE = 'zadosti-form-drawn:'

export const ACCOUNT_ROLES = ['member', 'editor_in_chief'] as const

export type AccountRole = (typeof ACCOUNT_ROLES)[number]

/** What the account is for, as the administrator reads it after _Účet chce jako_ (`20b`, `11b`). */
export const ACCOUNT_ROLE_LABELS: Readonly<Record<AccountRole, string>> = {
  editor_in_chief: 'šéfredaktor',
  member: 'člen spolku',
}

/** The form's values, trimmed; `email` as typed, so a re-drawn form shows it unchanged. */
export type RequestFormValues = {
  email: string
  firstName: string
  lastName: string
  message: string
  role: AccountRole
}

/** What is wrong with a field a person can mend; the page words it. */
export type FieldProblem = 'association' | 'format' | 'missing'

export type FieldErrors = Partial<Record<'email' | 'firstName' | 'lastName', FieldProblem>>

export type ParsedRequestForm =
  /** A field over its limit or a role that is not offered: only a forged form sends either. */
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
  // A form drawn before the field was renamed from `kind` still sends `kind`.
  let role = ACCOUNT_ROLES.find((each) => each === (form.get('role') ?? form.get('kind')))

  if (
    role === undefined ||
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

  return { errors, refused: false, values: { email, firstName, lastName, message, role } }
}

/** What is wrong with a name the administrator corrects (`20k`). */
export type NameProblem = 'long' | 'missing'

export type NameForm = {
  errors: Partial<Record<'firstName' | 'lastName', NameProblem>>
  values: { firstName: string; lastName: string }
}

/**
 * Reads _Opravit jméno_ (`20k`) by the applicant's own limits, trimmed. A name over the limit is
 * a problem to mend here, not a forged form: the fields have no `maxlength`, so a pasted name is
 * never cut short unseen.
 */
export function parseNameForm(form: FormData): NameForm {
  let values = { firstName: text(form, 'firstName'), lastName: text(form, 'lastName') }
  let errors: NameForm['errors'] = {}
  for (let field of ['firstName', 'lastName'] as const) {
    if (values[field] === '') errors[field] = 'missing'
    else if (values[field].length > NAME_MAX_LENGTH) errors[field] = 'long'
  }
  return { errors, values }
}

/** The contact address as the app stores and compares it. */
export function contactEmail(values: RequestFormValues): string {
  return normalizeEmail(values.email)
}

export function hasErrors(errors: object): boolean {
  return Object.keys(errors).length > 0
}

function text(form: FormData, name: string): string {
  let value = form.get(name)
  return typeof value === 'string' ? value.trim() : ''
}
