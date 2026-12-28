import * as schema from 'remix/data-schema'
import * as formSchema from 'remix/data-schema/form-data'

import type { AccountId } from '../account.ts'
import type { Settings } from '../invoice.ts'
import { isEmailLike } from './email-address.ts'
import { isWellFormedIco } from './registry.ts'

/**
 * The Nastavení sections: reading each one's form, validating it, and folding it back into
 * the stored settings.
 *
 * Same two-stage shape as the invoice form — `formSchema.object` extracts, a plain function
 * validates — for the same reason: `formSchema.object` is flat and cannot express the
 * "supplier is not usable without both a name and an IBAN" rule.
 *
 * ## Why every read takes the current settings
 *
 * A section posts only its own fields, and `TEXT` defaults an absent field to the empty
 * string. Read on its own, Fakturace's submission would therefore say the association has no
 * name — and saving it would be true. So a read starts from what is stored and lays this
 * section's fields over it, which makes "the fields this screen does not show" impossible to
 * touch rather than merely unlikely.
 *
 * `qrOnInvoice` is on none of the schemas for the same reason from the other side: `9a` puts
 * it below the button and outside the form, so it arrives through `preference` and every save
 * here carries it through untouched.
 */

const TEXT = schema.defaulted(schema.string(), '').transform((value) => value.trim())

const organizationFormSchema = formSchema.object({
  city: formSchema.field(TEXT, { name: 'supplier.city' }),
  email: formSchema.field(TEXT, { name: 'supplier.email' }),
  ico: formSchema.field(TEXT, { name: 'supplier.ico' }),
  name: formSchema.field(TEXT, { name: 'supplier.name' }),
  registration: formSchema.field(TEXT, { name: 'supplier.registration' }),
  signingAccountId: formSchema.field(TEXT, { name: 'signingAccountId' }),
  street: formSchema.field(TEXT, { name: 'supplier.street' }),
  vatNote: formSchema.field(TEXT, { name: 'invoice.vatNote' }),
  web: formSchema.field(TEXT, { name: 'supplier.web' }),
  zip: formSchema.field(TEXT, { name: 'supplier.zip' }),
})

const invoicingFormSchema = formSchema.object({
  accountNumber: formSchema.field(TEXT, { name: 'supplier.accountNumber' }),
  dueDays: formSchema.field(TEXT, { name: 'invoice.dueDays' }),
  footer: formSchema.field(TEXT, { name: 'invoice.footer' }),
  iban: formSchema.field(TEXT, { name: 'supplier.iban' }),
})

const emailFormSchema = formSchema.object({
  emailTemplate: formSchema.field(TEXT, { name: 'invoice.emailTemplate' }),
  reminderTemplate: formSchema.field(TEXT, { name: 'invoice.reminderTemplate' }),
})

export type SettingsFormValues = {
  invoice: {
    dueDays: string
    emailTemplate: string
    footer: string
    /** `'yes'` or `'no'` — the segmented control posts a word, not a checkbox. */
    qrOnInvoice: string
    reminderTemplate: string
    vatNote: string
  }
  /** The account id, or `''` for *Zatím nikdo* — a `<select>` has no null to post. */
  signingAccountId: string
  supplier: {
    accountNumber: string
    city: string
    email: string
    iban: string
    ico: string
    name: string
    registration: string
    street: string
    web: string
    zip: string
  }
}

/**
 * Only the fields that have a rule to break.
 *
 * Naming the rest would promise a message the app has no way to produce — every other field
 * on these screens is free text the association is entitled to leave empty.
 */
export type SettingsFormErrors = {
  invoice: Partial<Record<'dueDays', string>>
  supplier: Partial<Record<'email' | 'iban' | 'ico' | 'name', string>>
}

export type SettingsValidationResult =
  | { errors: SettingsFormErrors; ok: false }
  | { ok: true; settings: Settings }

/** Czech IBAN: CZ followed by 22 digits. Same check the Apps Script version applies. */
const IBAN_PATTERN = /^CZ\d{22}$/

export function noSettingsErrors(): SettingsFormErrors {
  return { invoice: {}, supplier: {} }
}

export function hasSettingsErrors(errors: SettingsFormErrors): boolean {
  return Object.keys(errors.supplier).length > 0 || Object.keys(errors.invoice).length > 0
}

export function readOrganizationForm(
  source: FormData | URLSearchParams,
  current: Settings,
): SettingsFormValues {
  let raw = schema.parse(organizationFormSchema, source)
  let values = toSettingsFormValues(current)

  return {
    invoice: { ...values.invoice, vatNote: raw.vatNote },
    signingAccountId: raw.signingAccountId,
    supplier: {
      ...values.supplier,
      city: raw.city,
      email: raw.email,
      ico: raw.ico,
      name: raw.name,
      registration: raw.registration,
      street: raw.street,
      web: raw.web,
      zip: raw.zip,
    },
  }
}

export function readInvoicingForm(
  source: FormData | URLSearchParams,
  current: Settings,
): SettingsFormValues {
  let raw = schema.parse(invoicingFormSchema, source)
  let values = toSettingsFormValues(current)

  return {
    invoice: { ...values.invoice, dueDays: raw.dueDays, footer: raw.footer },
    signingAccountId: values.signingAccountId,
    supplier: { ...values.supplier, accountNumber: raw.accountNumber, iban: raw.iban },
  }
}

export function readEmailForm(
  source: FormData | URLSearchParams,
  current: Settings,
): SettingsFormValues {
  let raw = schema.parse(emailFormSchema, source)
  let values = toSettingsFormValues(current)

  return {
    invoice: {
      ...values.invoice,
      emailTemplate: raw.emailTemplate,
      reminderTemplate: raw.reminderTemplate,
    },
    signingAccountId: values.signingAccountId,
    supplier: values.supplier,
  }
}

export function toSettingsFormValues(settings: Settings): SettingsFormValues {
  return {
    invoice: {
      dueDays: String(settings.invoice.dueDays),
      emailTemplate: settings.invoice.emailTemplate,
      footer: settings.invoice.footer,
      qrOnInvoice: settings.invoice.qrOnInvoice ? 'yes' : 'no',
      reminderTemplate: settings.invoice.reminderTemplate,
      vatNote: settings.invoice.vatNote,
    },
    signingAccountId: settings.signingAccountId ?? '',
    supplier: { ...settings.supplier },
  }
}

/**
 * Údaje spolku: who the association is, and the note it prints about VAT.
 *
 * The signature is not part of this: it belongs to a person rather than to the association,
 * and it has its own screen, its own form and its own route — so a failed text validation
 * can never drop an uploaded image, and re-uploading an image never risks rewriting the
 * bank details. Who signs *for* the association is here, because that is a fact the
 * association states about itself.
 *
 * `accountIds` is the set the picker was drawn from. The domain cannot ask a store which
 * accounts exist, and it must not take the caller's word for the value either — so the
 * caller passes the list it already had to load to draw the field. Required rather than
 * defaulted to empty: a caller who forgot it would not fail, it would quietly unappoint
 * whoever signs for the association on the next save.
 */
export function validateOrganizationForm(
  values: SettingsFormValues,
  current: Settings,
  accountIds: readonly AccountId[],
): SettingsValidationResult {
  let errors = noSettingsErrors()

  if (values.supplier.name === '') {
    errors.supplier.name = 'Vyplňte název dodavatele.'
  }

  if (values.supplier.email !== '' && !isEmailLike(values.supplier.email)) {
    errors.supplier.email = `"${values.supplier.email}" nevypadá jako e‑mailová adresa.`
  }

  if (values.supplier.ico !== '' && !isWellFormedIco(values.supplier.ico)) {
    errors.supplier.ico = 'IČO musí mít osm číslic.'
  }

  if (hasSettingsErrors(errors)) return { errors, ok: false }

  return {
    ok: true,
    settings: {
      ...current,
      invoice: { ...current.invoice, vatNote: values.invoice.vatNote },
      /* An id the app does not know is nobody, which is also what the picker offers as
         *Zatím nikdo*. It cannot be an error the person has to fix: the only ways to post
         one are a tampered form and an account deleted between drawing and saving, and
         neither is something to explain in a field. */
      signingAccountId: accountIds.includes(values.signingAccountId)
        ? values.signingAccountId
        : null,
      supplier: {
        ...current.supplier,
        city: values.supplier.city,
        email: values.supplier.email,
        ico: values.supplier.ico,
        name: values.supplier.name,
        registration: values.supplier.registration,
        street: values.supplier.street,
        web: values.supplier.web,
        zip: values.supplier.zip,
      },
    },
  }
}

/** Fakturace: what the document says about being paid. */
export function validateInvoicingForm(
  values: SettingsFormValues,
  current: Settings,
): SettingsValidationResult {
  let errors = noSettingsErrors()

  // Whitespace is stripped before checking, because an IBAN copied off a bank
  // statement almost always arrives in groups of four.
  let iban = values.supplier.iban.replace(/\s/g, '').toUpperCase()
  if (iban === '') {
    errors.supplier.iban = 'Vyplňte IBAN pro QR platbu na faktuře.'
  } else if (!IBAN_PATTERN.test(iban)) {
    errors.supplier.iban = 'Český IBAN má tvar CZ a 22 číslic (např. CZ6508000000000123456789).'
  }

  let dueDays = Number(values.invoice.dueDays)
  if (!Number.isInteger(dueDays) || dueDays < 1) {
    errors.invoice.dueDays = 'Splatnost musí být celý kladný počet dní.'
  }

  if (hasSettingsErrors(errors)) return { errors, ok: false }

  return {
    ok: true,
    settings: {
      ...current,
      invoice: { ...current.invoice, dueDays, footer: values.invoice.footer },
      supplier: {
        ...current.supplier,
        accountNumber: values.supplier.accountNumber,
        iban,
      },
    },
  }
}

/**
 * E-maily: the two default texts, folded straight in.
 *
 * No validation and therefore no result union — a template the association wants to leave
 * empty is a template the association is entitled to leave empty, and a placeholder it
 * misspells is caught where the message is composed, not here.
 */
export function applyEmailForm(values: SettingsFormValues, current: Settings): Settings {
  return {
    ...current,
    invoice: {
      ...current.invoice,
      emailTemplate: values.invoice.emailTemplate,
      reminderTemplate: values.invoice.reminderTemplate,
    },
  }
}

/** PNG magic bytes: an 8-byte signature every PNG file starts with. */
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

export const MAX_SIGNATURE_BYTES = 500 * 1024

/**
 * What a refused signature is told, wherever it is refused.
 *
 * One sentence for both causes and — more importantly — one string for both judges: the
 * browser turns a file away before it is sent, the server turns it away when it arrives,
 * and two texts for one rule drift apart within a year. Naming the format and the size
 * together is `9a`'s wording; which of the two failed is visible in the file itself.
 */
export const SIGNATURE_REFUSED = 'Podpis musí být PNG, nejvýš 500 kB.'

/**
 * Checks that the bytes really are a PNG.
 *
 * The declared MIME type comes from the browser and is trivially spoofed, so the
 * file is identified by its own content instead — the same approach the Apps
 * Script version takes.
 */
export function isPng(bytes: Uint8Array): boolean {
  if (bytes.length < PNG_SIGNATURE.length) return false
  return PNG_SIGNATURE.every((byte, index) => bytes[index] === byte)
}

export type SignatureUploadResult = { bytes: Uint8Array; ok: true } | { error: string; ok: false }

/**
 * Checks an uploaded signature and hands the bytes back.
 *
 * All this answers is whether the bytes may be filed at all — where they go and under what
 * key is `storeSignature`'s, so that only one place decides how a signature is stored.
 */
export function readSignatureUpload(bytes: Uint8Array): SignatureUploadResult {
  if (bytes.length === 0) {
    return { error: 'Vyberte soubor s podpisem.', ok: false }
  }
  if (bytes.length > MAX_SIGNATURE_BYTES || !isPng(bytes)) {
    return { error: SIGNATURE_REFUSED, ok: false }
  }

  return { bytes, ok: true }
}
