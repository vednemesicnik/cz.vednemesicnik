import { isEmailShaped } from '@vednemesicnik/ui/public/email-shape.ts'

import { type BirthDateProblem, readBirthDate } from './birth-date.ts'
import { formText } from './form-text.ts'
import { isPhoneNumber } from './phone-number.ts'

/**
 * The details of an application for membership (`10q`, `10v`) as the app reads them: what was
 * typed, checked against the limits of product § Limits before anything is stored.
 */

export const MEMBERSHIP_NAME_MAX_LENGTH = 100
export const MEMBERSHIP_ADDRESS_MAX_LENGTH = 300

/* What the form's stamp is signed for (`@vednemesicnik/server-kit/form-stamp.server.ts`), so no
   other form's stamp passes here. */
export const MEMBERSHIP_FORM_STAMP_PURPOSE = 'zadosti-membership-form-drawn:'

/** How long an application whose address was proved waits for its signed declaration. */
export const DRAFT_KEPT_FOR = Temporal.Duration.from({ hours: 30 * 24 })

/** The form's values, trimmed, a line's spaces made one; the date and the phone stay as typed. */
export type MembershipFormValues = {
  address: string
  birthDate: string
  email: string
  firstName: string
  lastName: string
  /** Empty when the applicant gave none. */
  phone: string
}

/** What is wrong with each field an applicant can mend; the page words it. */
export type MembershipFormErrors = {
  address?: 'long' | 'missing'
  birthDate?: BirthDateProblem
  email?: 'format'
  firstName?: 'long' | 'missing'
  lastName?: 'long' | 'missing'
  phone?: 'format'
}

export type MembershipForm = {
  /** The date of birth as it is stored, `2009-05-14`; `null` when it could not be read. */
  birthDate: string | null
  errors: MembershipFormErrors
  values: MembershipFormValues
}

/** A field of one line, which the declaration prints as one. */
function line(form: FormData, name: string): string {
  return formText(form, name).replace(/\s+/g, ' ')
}

function lengthProblem(value: string, limit: number): 'long' | 'missing' | undefined {
  if (value === '') return 'missing'
  return value.length > limit ? 'long' : undefined
}

/**
 * Reads the form. Every field over its limit is one to mend, never a forged form: the fields have
 * no `maxlength`, so a pasted text is never cut short unseen.
 *
 * @param today The day on the association's clock, after which nobody was born yet.
 */
export function parseMembershipForm(form: FormData, today: Temporal.PlainDate): MembershipForm {
  let values: MembershipFormValues = {
    address: line(form, 'address'),
    birthDate: line(form, 'birthDate'),
    email: formText(form, 'email'),
    firstName: line(form, 'firstName'),
    lastName: line(form, 'lastName'),
    phone: line(form, 'phone'),
  }
  let birthDate = readBirthDate(values.birthDate, today)
  let problems: MembershipFormErrors = {
    address: lengthProblem(values.address, MEMBERSHIP_ADDRESS_MAX_LENGTH),
    birthDate: birthDate.ok ? undefined : birthDate.problem,
    email: isEmailShaped(values.email) ? undefined : 'format',
    firstName: lengthProblem(values.firstName, MEMBERSHIP_NAME_MAX_LENGTH),
    lastName: lengthProblem(values.lastName, MEMBERSHIP_NAME_MAX_LENGTH),
    phone: values.phone === '' || isPhoneNumber(values.phone) ? undefined : 'format',
  }
  return {
    birthDate: birthDate.ok ? birthDate.date.toString() : null,
    errors: Object.fromEntries(
      Object.entries(problems).filter(([, problem]) => problem !== undefined),
    ) as MembershipFormErrors,
    values,
  }
}
