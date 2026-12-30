import { keptText } from '@vednemesicnik/ui/public/kept-text.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { EMAIL_REFUSED } from './email-refused.ts'
import { groupedIban, isCzechIban, plainIban } from './iban.ts'
import type { Settings } from './invoice.ts'
import { PAYMENT_TERM_REFUSED, readPaymentTerm } from './payment-term.ts'
import { isEmailLike } from './public/email-address.ts'
import { isWellFormedIco } from './public/registry.ts'

/** What the fields of a value hold or say, by their names. */
export type SettingFields = Readonly<Record<string, string>>

/** Why a field was refused, by its name. */
export type SettingErrors = Readonly<Record<string, string | undefined>>

type FieldBase = { hint?: string; label: string; name: string }

/** One field of a value's dialog. */
export type SettingField = FieldBase &
  (
    | {
        isRequired?: boolean
        kind: 'text'
        /** The keyboard of a phone has only digits, so not for a value with any other mark. */
        isNumeric?: boolean
        type?: 'email' | 'number'
      }
    | { kind: 'long-text'; rows: number }
    | { kind: 'choice'; options: readonly { detail: string; label: string; value: string }[] }
  )

/** One value of the association's that a dialog over Settings changes (`9a`). */
export type Setting = {
  /** The settings with the value the fields hold, on those stored in the turn that writes them. */
  change: (fields: SettingFields, stored: Settings) => Settings
  /** What is wrong with the fields; without it every one may hold anything. */
  errorsOf?: (fields: SettingFields) => SettingErrors
  fields: readonly SettingField[]
  read: (settings: Settings) => SettingFields
  title: string
}

const POSTCODE = /^\d{5}$/

/** A text of the supplier's of one line, which the document prints as it stands. */
function supplierText(name: 'name' | 'registration', field: SettingField, title: string) {
  return {
    change: (fields, stored) => ({
      ...stored,
      supplier: { ...stored.supplier, [name]: fields[name] ?? '' },
    }),
    fields: [field],
    read: ({ supplier }) => ({ [name]: supplier[name] }),
    title,
  } satisfies Setting
}

/** A text of the document of one line, since the document breaks none. */
function documentText(name: 'footer' | 'vatNote', words: { label: string; title: string }) {
  return {
    change: (fields, stored) => ({
      ...stored,
      invoice: { ...stored.invoice, [name]: fields[name] ?? '' },
    }),
    fields: [{ kind: 'text', label: words.label, name }],
    read: ({ invoice }) => ({ [name]: invoice[name] }),
    title: words.title,
  } satisfies Setting
}

/** The values of _Údaje spolku_, by the last part of their address. */
export const ORGANIZATION: Readonly<Record<string, Setting>> = {
  name: {
    ...supplierText(
      'name',
      { isRequired: true, kind: 'text', label: 'Název', name: 'name' },
      tied`Název spolku`,
    ),
    errorsOf: ({ name }) => (name === '' ? { name: tied`Vyplňte název spolku.` } : {}),
  },
  address: {
    change: ({ city = '', street = '', zip = '' }, stored) => ({
      ...stored,
      supplier: { ...stored.supplier, city, street, zip },
    }),
    errorsOf: ({ zip = '' }) =>
      zip === '' || POSTCODE.test(zip.replace(/\s/g, ''))
        ? {}
        : { zip: tied`PSČ musí mít pět číslic.` },
    fields: [
      { kind: 'text', label: tied`Ulice a číslo`, name: 'street' },
      { hint: tied`Pět číslic.`, isNumeric: true, kind: 'text', label: 'PSČ', name: 'zip' },
      { kind: 'text', label: 'Obec', name: 'city' },
    ],
    read: ({ supplier: { city, street, zip } }) => ({ city, street, zip }),
    title: tied`Adresa spolku`,
  },
  'company-number': {
    change: ({ ico = '' }, stored) => ({ ...stored, supplier: { ...stored.supplier, ico } }),
    errorsOf: ({ ico = '' }) =>
      ico === '' || isWellFormedIco(ico) ? {} : { ico: tied`IČO musí mít osm číslic.` },
    fields: [{ hint: tied`Osm číslic.`, isNumeric: true, kind: 'text', label: 'IČO', name: 'ico' }],
    read: ({ supplier: { ico } }) => ({ ico }),
    title: tied`IČO spolku`,
  },
  contact: {
    change: ({ email = '', web = '' }, stored) => ({
      ...stored,
      supplier: { ...stored.supplier, email, web },
    }),
    errorsOf: ({ email = '' }) =>
      email === '' || isEmailLike(email) ? {} : { email: EMAIL_REFUSED },
    fields: [
      { kind: 'text', label: 'Web', name: 'web' },
      { kind: 'text', label: 'E‑mail', name: 'email', type: 'email' },
    ],
    read: ({ supplier: { email, web } }) => ({ email, web }),
    title: tied`Web a e‑mail spolku`,
  },
  registration: supplierText(
    'registration',
    { kind: 'text', label: tied`Zápis ve spolkovém rejstříku`, name: 'registration' },
    tied`Zápis ve spolkovém rejstříku`,
  ),
  'vat-note': documentText('vatNote', {
    label: tied`Poznámka k DPH`,
    title: tied`Poznámka k DPH`,
  }),
}

/** The values of _Vystavování faktur_, by the last part of their address. */
export const INVOICING: Readonly<Record<string, Setting>> = {
  'bank-account': {
    change: ({ accountNumber = '', iban = '' }, stored) => ({
      ...stored,
      supplier: { ...stored.supplier, accountNumber, iban: plainIban(iban) },
    }),
    errorsOf: ({ iban = '' }) => {
      if (iban === '') return { iban: tied`Vyplňte IBAN. Na dokladu se tiskne i bez QR kódu.` }
      return isCzechIban(plainIban(iban))
        ? {}
        : { iban: tied`Český IBAN začíná písmeny CZ, po kterých následuje 22 číslic.` }
    },
    fields: [
      { kind: 'text', label: tied`Číslo účtu`, name: 'accountNumber' },
      {
        hint: tied`IBAN se tiskne na dokladu. Při zapnuté QR platbě se z něj vytváří i QR kód.`,
        isRequired: true,
        kind: 'text',
        label: 'IBAN',
        name: 'iban',
      },
    ],
    read: ({ supplier: { accountNumber, iban } }) => ({ accountNumber, iban: groupedIban(iban) }),
    title: tied`Bankovní účet`,
  },
  'due-days': {
    change: ({ dueDays }, stored) => ({
      ...stored,
      invoice: { ...stored.invoice, dueDays: Number(dueDays) },
    }),
    errorsOf: ({ dueDays }) =>
      readPaymentTerm(dueDays ?? '') === null ? { dueDays: PAYMENT_TERM_REFUSED } : {},
    fields: [
      {
        hint: tied`U nových faktur se předvyplní tato splatnost, pokud odběratel nemá vlastní. Na každé faktuře ji můžete změnit.`,
        isRequired: true,
        kind: 'text',
        label: tied`Počet dní`,
        name: 'dueDays',
        type: 'number',
      },
    ],
    read: ({ invoice: { dueDays } }) => ({ dueDays: String(dueDays) }),
    title: tied`Splatnost faktur`,
  },
  footer: documentText('footer', {
    label: tied`Text v patičce faktury`,
    title: tied`Text v patičce faktury`,
  }),
  'payment-qr': {
    /* Only an explicit _Ne_ turns the code off: a form that lost the choice leaves it printed. */
    change: ({ paymentQr }, stored) => ({
      ...stored,
      invoice: { ...stored.invoice, qrOnInvoice: paymentQr !== 'no' },
    }),
    fields: [
      {
        hint: tied`Volba se projeví i v uložených konceptech. Vystavené doklady se nezmění.`,
        kind: 'choice',
        label: tied`Tisknout QR kód?`,
        name: 'paymentQr',
        options: [
          {
            detail: tied`Odběratel může zaplatit převodem z mobilu bez opisování čísla účtu.`,
            label: 'Ano',
            value: 'yes',
          },
          {
            detail: tied`Na dokladu zůstane číslo účtu a variabilní symbol.`,
            label: 'Ne',
            value: 'no',
          },
        ],
      },
    ],
    read: ({ invoice: { qrOnInvoice } }) => ({ paymentQr: qrOnInvoice ? 'yes' : 'no' }),
    title: tied`QR platba na faktuře`,
  },
}

const PLACEHOLDERS = tied`Značky {castka}, {cislo}, {dodavatel}, {odberatel}, {predmet}, {splatnost} se nahradí údaji z faktury.`

/**
 * _E‑maily_ (`9j`): the texts an invoice and a reminder go out with unless somebody changes them.
 * Either may be left empty, and a placeholder written wrong shows where the message is composed.
 */
export const EMAIL_TEXTS: Setting = {
  change: ({ emailTemplate = '', reminderTemplate = '' }, stored) => ({
    ...stored,
    invoice: { ...stored.invoice, emailTemplate, reminderTemplate },
  }),
  fields: [
    {
      hint: PLACEHOLDERS,
      kind: 'long-text',
      label: tied`Text e‑mailu s fakturou`,
      name: 'emailTemplate',
      rows: 7,
    },
    {
      hint: PLACEHOLDERS,
      kind: 'long-text',
      label: tied`Text upomínky`,
      name: 'reminderTemplate',
      rows: 9,
    },
  ],
  read: ({ invoice: { emailTemplate, reminderTemplate } }) => ({ emailTemplate, reminderTemplate }),
  title: 'E‑maily',
}

/**
 * What a submitted form holds of the value's own fields. A browser sends the line ends of a text as
 * CRLF, which would make a text nobody touched differ from the stored one and stand among the
 * changes of Settings, so every text is read as it is kept.
 */
export function submittedFields({ fields }: Setting, form: FormData): SettingFields {
  return Object.fromEntries(
    fields.map(({ name }) => {
      let value = form.get(name)
      return [name, typeof value === 'string' ? keptText(value) : '']
    }),
  )
}
