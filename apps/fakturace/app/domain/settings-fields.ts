import type { FieldChange } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'

import type { Settings, Supplier } from './invoice.ts'

/*
 * The fields of Settings whose changes are recorded, as `settings_changes.field` names them. The
 * page of changes (`9o`) words each of them, `actions/settings/changes/change-view.tsx`.
 */

/** The field a connection of the app's account is recorded under. */
export const ACCOUNT_FIELD = 'app-account'

/** The association's address on one line, without the parts nobody filled in. */
export function supplierAddress({ city, street, zip }: Supplier): string {
  let town = [zip, city].filter((part) => part !== '').join(' ')
  return [street, town].filter((part) => part !== '').join(', ')
}

/** What a save of a section of Settings can change, in the order the page shows it. */
const SAVED_FIELDS = {
  name: ({ supplier }) => supplier.name,
  address: ({ supplier }) => supplierAddress(supplier),
  ico: ({ supplier }) => supplier.ico,
  web: ({ supplier }) => supplier.web,
  email: ({ supplier }) => supplier.email,
  registration: ({ supplier }) => supplier.registration,
  'vat-note': ({ invoice }) => invoice.vatNote,
  'account-number': ({ supplier }) => supplier.accountNumber,
  iban: ({ supplier }) => supplier.iban,
  'due-days': ({ invoice }) => String(invoice.dueDays),
  'invoice-footer': ({ invoice }) => invoice.footer,
  'payment-qr': ({ invoice }) => (invoice.qrOnInvoice ? 'yes' : 'no'),
  'invoice-email': ({ invoice }) => invoice.emailTemplate,
  'reminder-email': ({ invoice }) => invoice.reminderTemplate,
  units: ({ units }) => JSON.stringify(units),
} satisfies Record<string, (settings: Settings) => string>

/**
 * A field a change is recorded under. Beside those a save changes, the groups with access and the
 * administrators, an address each; who signs for the association and whose signature an
 * administrator took off, both by the person's address; and the app's account, when it is connected.
 */
export type SettingsFieldName =
  | keyof typeof SAVED_FIELDS
  | typeof ACCOUNT_FIELD
  | 'access-group'
  | 'administrator'
  | 'signature'
  | 'signer'

/** What a save changed. A field with nothing in it is `null`. */
export function changesOf(stored: Settings, saved: Settings): FieldChange[] {
  return Object.entries(SAVED_FIELDS)
    .map(([field, valueIn]) => ({
      field,
      newValue: valueIn(saved) || null,
      oldValue: valueIn(stored) || null,
    }))
    .filter(({ newValue, oldValue }) => newValue !== oldValue)
}

/** The units a change recorded, out of the JSON it keeps them in. */
export function recordedUnits(value: string | null): string[] {
  return value === null ? [] : (JSON.parse(value) as string[])
}
