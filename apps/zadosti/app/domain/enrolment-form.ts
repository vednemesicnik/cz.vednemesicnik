import { isEmailShaped } from '@vednemesicnik/ui/public/email-shape.ts'

import { formText } from './form-text.ts'
import { isPhoneNumber } from './phone-number.ts'
import { MESSAGE_MAX_LENGTH } from './request-form.ts'

/**
 * The enrolment's form (`10n`) as the app reads it: what was typed, checked against the limits of
 * product § Limits before anything is stored.
 */

/* The roster in Publikace keeps the whole name in 100 characters: 49 each and the space between
   (`apps/publikace/app/domain/public/roster-form.ts`). */
export const ENROLMENT_NAME_MAX_LENGTH = 49

/* What the form's stamp is signed for (`@vednemesicnik/server-kit/form-stamp.server.ts`), so no
   other form's stamp passes here. */
export const ENROLMENT_FORM_STAMP_PURPOSE = 'zadosti-enrolment-form-drawn:'

/** The form's values, trimmed; the rest as typed, so a form drawn again shows it unchanged. */
export type EnrolmentFormValues = {
  email: string
  firstName: string
  /** What the applicant would like to do, empty when they wrote nothing. */
  interest: string
  lastName: string
  phone: string
}

/** What is wrong with each field an applicant can mend; the page words it. */
export type EnrolmentFormErrors = {
  email?: 'format'
  firstName?: 'long' | 'missing'
  interest?: 'long'
  lastName?: 'long' | 'missing'
  phone?: 'format' | 'missing'
}

export type EnrolmentForm = { errors: EnrolmentFormErrors; values: EnrolmentFormValues }

/**
 * Reads the form. Every field over its limit is one to mend, never a forged form: the fields have
 * no `maxlength`, so a pasted text is never cut short unseen.
 */
export function parseEnrolmentForm(form: FormData): EnrolmentForm {
  let values = {
    email: formText(form, 'email'),
    /* On the roster and on the magazine's web a name is one line. */
    firstName: formText(form, 'firstName').replace(/\s+/g, ' '),
    interest: formText(form, 'interest').replaceAll('\r\n', '\n'),
    lastName: formText(form, 'lastName').replace(/\s+/g, ' '),
    phone: formText(form, 'phone'),
  }
  let errors: EnrolmentFormErrors = {}
  for (let field of ['firstName', 'lastName'] as const) {
    if (values[field] === '') errors[field] = 'missing'
    else if (values[field].length > ENROLMENT_NAME_MAX_LENGTH) errors[field] = 'long'
  }
  if (!isEmailShaped(values.email)) errors.email = 'format'
  if (values.phone === '') errors.phone = 'missing'
  else if (!isPhoneNumber(values.phone)) errors.phone = 'format'
  if (values.interest.length > MESSAGE_MAX_LENGTH) errors.interest = 'long'
  return { errors, values }
}
