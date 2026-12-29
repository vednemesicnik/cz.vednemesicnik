import * as schema from 'remix/data-schema'
import * as formSchema from 'remix/data-schema/form-data'

import type { Customer, CustomerDraft } from './customer.ts'
import { readDelivery, readPayment } from './customer.ts'
import { isEmailLike } from './public/email-address.ts'
import { readRounding } from './public/money.ts'
import { isWellFormedIco, normalizeIco } from './public/registry.ts'

/**
 * The customer form: reading it, validating it, and turning it into a draft.
 *
 * Same two-stage shape as `invoice-form.ts` and for the same reason — `formSchema.object`
 * pulls typed values out of `FormData` but cannot express a rule that spans fields.
 *
 * Two fields are required and no more: **the name and the e-mail**. The design is
 * explicit that a half-filled customer is otherwise a legitimate record which the
 * list *marks* rather than refuses — someone typing a name off a grant application
 * at four in the afternoon should not be blocked on an IČO they will look up
 * tomorrow, and a private individual has none to give. What an incomplete record
 * cannot do is have an invoice issued against it, and that check is a different one:
 * it is about the address, and it lives in `missingBillingDetails`.
 */

const TEXT = schema.defaulted(schema.string(), '').transform((value) => value.trim())

const customerFormSchema = formSchema.object({
  ccEmail: formSchema.field(TEXT),
  city: formSchema.field(TEXT),
  contactName: formSchema.field(TEXT),
  delivery: formSchema.field(TEXT),
  dueDays: formSchema.field(TEXT),
  email: formSchema.field(TEXT),
  founder: formSchema.field(TEXT),
  identificationNumber: formSchema.field(TEXT),
  name: formSchema.field(TEXT),
  note: formSchema.field(TEXT),
  payment: formSchema.field(TEXT),
  rounding: formSchema.field(TEXT),
  phone: formSchema.field(TEXT),
  street: formSchema.field(TEXT),
  taxNumber: formSchema.field(TEXT),
  zip: formSchema.field(TEXT),
})

/** The form exactly as submitted — every value still a string. */
export type CustomerFormValues = {
  ccEmail: string
  city: string
  contactName: string
  delivery: string
  /** Blank means "use the association's default term". */
  dueDays: string
  email: string
  founder: string
  identificationNumber: string
  name: string
  note: string
  payment: string
  phone: string
  rounding: string
  street: string
  taxNumber: string
  zip: string
}

export type CustomerFormErrors = Partial<Record<keyof CustomerFormValues, string>>

export type CustomerValidationResult =
  | { draft: CustomerDraft; ok: true }
  | { errors: CustomerFormErrors; ok: false }

export function readCustomerForm(source: FormData | URLSearchParams): CustomerFormValues {
  return schema.parse(customerFormSchema, source)
}

export function noCustomerErrors(): CustomerFormErrors {
  return {}
}

export function validateCustomerForm(values: CustomerFormValues): CustomerValidationResult {
  let errors: CustomerFormErrors = {}

  if (values.name === '') {
    errors.name = 'Vyplňte název nebo jméno odběratele.'
  }
  // Required, unlike everything else here: an invoice with nowhere to go is a
  // record of an intention, not a step towards being paid.
  if (values.email === '') {
    errors.email = 'Vyplňte e‑mail — bez něj nelze fakturu odeslat.'
  } else if (!isEmailLike(values.email)) {
    errors.email = `"${values.email}" nevypadá jako e‑mailová adresa — chybí doména za @.`
  }
  if (values.ccEmail !== '' && !isEmailLike(values.ccEmail)) {
    errors.ccEmail = `"${values.ccEmail}" nevypadá jako e‑mailová adresa.`
  }
  if (values.identificationNumber !== '' && !isWellFormedIco(values.identificationNumber)) {
    errors.identificationNumber = 'IČO musí mít osm číslic.'
  }

  let dueDays: number | null = null
  if (values.dueDays !== '') {
    let parsed = Number(values.dueDays)
    if (!Number.isInteger(parsed) || parsed < 0) {
      errors.dueDays = 'Splatnost zadejte jako celý počet dní.'
    } else {
      dueDays = parsed
    }
  }

  if (Object.keys(errors).length > 0) return { errors, ok: false }

  return {
    draft: {
      ccEmail: values.ccEmail,
      city: values.city,
      contactName: values.contactName,
      delivery: readDelivery(values.delivery),
      dueDays,
      email: values.email,
      founder: values.founder,
      identificationNumber: normalizeIco(values.identificationNumber),
      name: values.name,
      note: values.note,
      payment: readPayment(values.payment),
      rounding: readRounding(values.rounding),
      phone: values.phone,
      street: values.street,
      taxNumber: values.taxNumber,
      zip: values.zip,
    },
    ok: true,
  }
}

export function toCustomerFormValues(customer: Customer): CustomerFormValues {
  return {
    ccEmail: customer.ccEmail,
    city: customer.city,
    contactName: customer.contactName,
    delivery: customer.delivery,
    dueDays: customer.dueDays === null ? '' : String(customer.dueDays),
    email: customer.email,
    founder: customer.founder,
    identificationNumber: customer.identificationNumber,
    name: customer.name,
    note: customer.note,
    payment: customer.payment,
    rounding: customer.rounding,
    phone: customer.phone,
    street: customer.street,
    taxNumber: customer.taxNumber,
    zip: customer.zip,
  }
}

export function emptyCustomerFormValues(): CustomerFormValues {
  return {
    ccEmail: '',
    city: '',
    contactName: '',
    delivery: 'email',
    dueDays: '',
    email: '',
    founder: '',
    identificationNumber: '',
    name: '',
    note: '',
    payment: 'bank',
    phone: '',
    rounding: 'none',
    street: '',
    taxNumber: '',
    zip: '',
  }
}
