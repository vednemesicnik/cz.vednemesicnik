import { type BirthDateProblem, readBirthDate, shownBirthDate } from './birth-date.ts'
import { shownPostalCode } from './donation-words.ts'
import { EMAIL_MAX_LENGTH, isEmailAddress, normalizeEmail } from './email.ts'
import { formText } from './form-text.ts'
import { shownBankAccount } from './public/bank-account.ts'
import { type CompanyNumberProblem, readCompanyNumber } from './public/company-number.ts'
import {
  type AccountProblem,
  MAX_ACCOUNTS,
  readDonationAccounts,
} from './public/donation-accounts.ts'
import { MESSAGE_MAX_LENGTH, NAME_MAX_LENGTH } from './request-form.ts'
import { pragueDate } from './time.ts'

/**
 * The donor's form (`10i`) as the app reads it: what was typed, checked against the limits of
 * product § Limits before anything is stored, and the donation it describes.
 */

export const DONOR_TYPES = ['person', 'sole_trader', 'company'] as const

export type DonorType = (typeof DONOR_TYPES)[number]

export const COMPANY_NAME_MAX_LENGTH = 200
export const STREET_MAX_LENGTH = 200
export const CITY_MAX_LENGTH = 100
/* No date or number a donor means is longer; one that is was not typed into this form. */
const SHORT_VALUE_MAX_LENGTH = 200

/* What the form's stamp is signed for (`@vednemesicnik/server-kit/form-stamp.server.ts`), so no
   other form's stamp passes here. */
export const DONATION_FORM_STAMP_PURPOSE = 'zadosti-donation-form-drawn:'

/** Who the donor is, as the confirmation names them. */
export type Donor =
  | { birthDate: string; firstName: string; lastName: string; type: 'person' }
  | { companyNumber: string; firstName: string; lastName: string; type: 'sole_trader' }
  | { companyName: string; companyNumber: string; type: 'company' }

/** What a confirmation is asked for, as it is stored: every value in one shape. */
export type Donation = {
  /** The accounts it came from, in the donor's order (`readBankAccount`). */
  accounts: readonly string[]
  city: string
  donor: Donor
  /** Five digits, without the space. */
  postalCode: string
  street: string
  year: number
}

/** The form's values as typed, trimmed, so a form drawn again shows them unchanged. */
export type DonationFormValues = {
  accounts: readonly string[]
  birthDate: string
  city: string
  companyName: string
  companyNumber: string
  donorType: DonorType
  email: string
  firstName: string
  lastName: string
  message: string
  postalCode: string
  street: string
  year: number
}

/** What is wrong with each field a donor can mend; the page words it. */
export type DonationFormErrors = {
  /** By the account's place in the form. */
  accounts?: ReadonlyMap<number, AccountProblem>
  birthDate?: BirthDateProblem
  city?: 'long' | 'missing'
  companyName?: 'long' | 'missing'
  companyNumber?: CompanyNumberProblem
  email?: 'format'
  firstName?: 'long' | 'missing'
  lastName?: 'long' | 'missing'
  message?: 'long'
  postalCode?: 'format'
  street?: 'long' | 'missing'
}

export type ParsedDonationForm =
  /** A year or a donor type that is not offered, or more accounts: only a forged form sends one. */
  | { outcome: 'refused' }
  | { errors: DonationFormErrors; outcome: 'invalid'; values: DonationFormValues }
  | {
      contactEmail: string
      donation: Donation
      message: string
      outcome: 'valid'
      values: DonationFormValues
    }

/** The years a confirmation can be asked for, the last one first: a year has to be over. */
export function donationYears(at: Temporal.Instant): readonly number[] {
  let { year } = Temporal.PlainDate.from(pragueDate(at))
  return [year - 1, year - 2, year - 3]
}

/**
 * The form as it was typed, checked no further than what the page needs to draw it again; `null`
 * for a forged one.
 */
export function readDonationForm(form: FormData, at: Temporal.Instant): DonationFormValues | null {
  let year = donationYears(at).find((each) => String(each) === form.get('year'))
  let donorType = DONOR_TYPES.find((each) => each === form.get('donorType'))
  let accounts = form
    .getAll('account')
    .map((account) => (typeof account === 'string' ? account.trim() : ''))
  let values = {
    accounts: accounts.length === 0 ? [''] : accounts,
    birthDate: formText(form, 'birthDate'),
    city: formText(form, 'city'),
    companyName: formText(form, 'companyName'),
    companyNumber: formText(form, 'companyNumber'),
    email: formText(form, 'email'),
    firstName: formText(form, 'firstName'),
    lastName: formText(form, 'lastName'),
    message: formText(form, 'message').replaceAll('\r\n', '\n'),
    postalCode: formText(form, 'postalCode'),
    street: formText(form, 'street'),
  }
  let isForged =
    accounts.length > MAX_ACCOUNTS ||
    [...accounts, values.birthDate, values.companyNumber, values.postalCode].some(
      (value) => value.length > SHORT_VALUE_MAX_LENGTH,
    )
  if (year === undefined || donorType === undefined || isForged) return null
  return { ...values, donorType, year }
}

/**
 * Reads the form a donor sends. The fields of another donor type are not read: they are hidden,
 * and what somebody typed there before they changed the type is not asked for.
 */
export function parseDonationForm(form: FormData, at: Temporal.Instant): ParsedDonationForm {
  let values = readDonationForm(form, at)
  if (values === null) return { outcome: 'refused' }

  let errors: DonationFormErrors = {}
  let donor = readDonor(values, at, errors)
  let postalCode = values.postalCode.replace(/\s/g, '')
  if (!/^\d{5}$/.test(postalCode)) errors.postalCode = 'format'
  checkText(errors, 'street', values.street, STREET_MAX_LENGTH)
  checkText(errors, 'city', values.city, CITY_MAX_LENGTH)
  if (values.email.length > EMAIL_MAX_LENGTH || !isEmailAddress(values.email)) {
    errors.email = 'format'
  }
  if (values.message.length > MESSAGE_MAX_LENGTH) errors.message = 'long'
  let read = readDonationAccounts(values.accounts)
  if (read.problems.size > 0) errors.accounts = read.problems

  if (donor === null || Object.keys(errors).length > 0) {
    return { errors, outcome: 'invalid', values }
  }
  let { city, email, message, street, year } = values
  return {
    contactEmail: normalizeEmail(email),
    donation: { accounts: read.accounts, city, donor, postalCode, street, year },
    message,
    outcome: 'valid',
    values,
  }
}

/** The form's values of a donation already stored, for _Opravit údaje_ on the code step. */
export function donationFormValues(
  donation: Donation,
  contact: { contactEmail: string; message: string },
): DonationFormValues {
  let { accounts, city, donor, postalCode, street, year } = donation
  return {
    accounts: accounts.map(shownBankAccount),
    birthDate: donor.type === 'person' ? shownBirthDate(donor.birthDate) : '',
    city,
    companyName: donor.type === 'company' ? donor.companyName : '',
    companyNumber: donor.type === 'person' ? '' : donor.companyNumber,
    donorType: donor.type,
    email: contact.contactEmail,
    firstName: donor.type === 'company' ? '' : donor.firstName,
    lastName: donor.type === 'company' ? '' : donor.lastName,
    message: contact.message,
    postalCode: shownPostalCode(postalCode),
    street,
    year,
  }
}

/**
 * What tells one donor's requests from an address apart: the year and who the donor is. A second
 * request with the same scope does not start to wait (`10m`).
 */
export function donationScope({ donor, year }: Donation): string {
  let who = donor.type === 'person' ? donor.birthDate : donor.companyNumber
  return `${year} ${who}`
}

function readDonor(
  values: DonationFormValues,
  at: Temporal.Instant,
  errors: DonationFormErrors,
): Donor | null {
  let { companyName, donorType, firstName, lastName } = values
  if (donorType === 'person') {
    checkText(errors, 'firstName', firstName, NAME_MAX_LENGTH)
    checkText(errors, 'lastName', lastName, NAME_MAX_LENGTH)
    let birth = readBirthDate(values.birthDate, Temporal.PlainDate.from(pragueDate(at)))
    if (birth.ok) return { birthDate: birth.date.toString(), firstName, lastName, type: donorType }
    errors.birthDate = birth.problem
    return null
  }

  let company = readCompanyNumber(values.companyNumber)
  if (!company.ok) errors.companyNumber = company.problem
  if (donorType === 'company') {
    checkText(errors, 'companyName', companyName, COMPANY_NAME_MAX_LENGTH)
    return company.ok ? { companyName, companyNumber: company.number, type: donorType } : null
  }
  checkText(errors, 'firstName', firstName, NAME_MAX_LENGTH)
  checkText(errors, 'lastName', lastName, NAME_MAX_LENGTH)
  return company.ok ? { companyNumber: company.number, firstName, lastName, type: donorType } : null
}

function checkText(
  errors: DonationFormErrors,
  field: 'city' | 'companyName' | 'firstName' | 'lastName' | 'street',
  value: string,
  maxLength: number,
) {
  if (value === '') errors[field] = 'missing'
  else if (value.length > maxLength) errors[field] = 'long'
}
