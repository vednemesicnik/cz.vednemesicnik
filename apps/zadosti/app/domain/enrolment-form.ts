import { isEmailShaped } from '@vednemesicnik/ui/public/email-shape.ts'

import { formText } from './form-text.ts'
import { isPhoneNumber } from './phone-number.ts'
import { MESSAGE_MAX_LENGTH, type NameForm } from './request-form.ts'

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

/** The form's values, trimmed, with a name's spaces made one; the phone stays as typed. */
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
 * Reads the name alone, as the form gives it and as _Opravit jméno_ corrects it (`22c`): on the
 * roster and on the magazine's web it is one line, so its spaces are made one.
 */
export function parseEnrolmentName(form: FormData): NameForm {
  let values = {
    firstName: formText(form, 'firstName').replace(/\s+/g, ' '),
    lastName: formText(form, 'lastName').replace(/\s+/g, ' '),
  }
  let errors: NameForm['errors'] = {}
  for (let field of ['firstName', 'lastName'] as const) {
    if (values[field] === '') errors[field] = 'missing'
    else if (values[field].length > ENROLMENT_NAME_MAX_LENGTH) errors[field] = 'long'
  }
  return { errors, values }
}

/**
 * Reads the form. Every field over its limit is one to mend, never a forged form: the fields have
 * no `maxlength`, so a pasted text is never cut short unseen.
 */
export function parseEnrolmentForm(form: FormData): EnrolmentForm {
  let name = parseEnrolmentName(form)
  let values = {
    ...name.values,
    email: formText(form, 'email'),
    interest: formText(form, 'interest').replaceAll('\r\n', '\n'),
    phone: formText(form, 'phone'),
  }
  let errors: EnrolmentFormErrors = { ...name.errors }
  if (!isEmailShaped(values.email)) errors.email = 'format'
  if (values.phone === '') errors.phone = 'missing'
  else if (!isPhoneNumber(values.phone)) errors.phone = 'format'
  if (values.interest.length > MESSAGE_MAX_LENGTH) errors.interest = 'long'
  return { errors, values }
}
