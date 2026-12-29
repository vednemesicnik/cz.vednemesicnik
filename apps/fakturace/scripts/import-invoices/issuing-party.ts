import type { IssuingParty } from '../../app/domain/invoice.ts'
import { restoreIco } from './billed-party.ts'
import type { Finding } from './finding.ts'
import type { SheetRow } from './sheet-table.ts'

/** What an invoice cannot be issued without, so an imported one cannot either. */
const REQUIRED_KEYS = new Set([
  'supplier.accountNumber',
  'supplier.city',
  'supplier.iban',
  'supplier.ico',
  'supplier.name',
  'supplier.street',
  'supplier.zip',
])

/**
 * The association as `Nastavení` has it, which every imported invoice keeps as its own side.
 *
 * It is what the spreadsheet says today: how the association stood on the day of an older invoice is
 * only in its PDF. The signature is not carried over, the PDF has it. Every invoice of the
 * spreadsheet was printed with a payment code.
 */
export function readIssuingParty(rows: readonly SheetRow[]): {
  issuer: IssuingParty
  problems: Finding[]
} {
  let problems: Finding[] = []
  let values = new Map(
    [...Map.groupBy(rows, ({ cells }) => cells['Klíč'] ?? '')].map(([key, found]) => [
      key,
      found.map(({ cells }) => cells['Hodnota'] ?? ''),
    ]),
  )
  let valueOf = (key: string) => {
    let refuse = (message: string) => {
      problems.push({ column: 'Klíč', message: `${key} ${message}`, sheet: 'Nastavení' })
    }
    let [value, ...others] = values.get(key) ?? []
    if (value === undefined) refuse('is missing.')
    else if (others.length > 0) refuse('is there more than once.')
    else if (value === '' && REQUIRED_KEYS.has(key)) refuse('has no value.')
    return value ?? ''
  }

  let issuer: IssuingParty = {
    footer: valueOf('invoice.footer'),
    qrOnInvoice: true,
    signature: null,
    supplier: {
      accountNumber: valueOf('supplier.accountNumber'),
      city: valueOf('supplier.city'),
      email: valueOf('supplier.email'),
      iban: valueOf('supplier.iban').replace(/\s/g, ''),
      ico: restoreIco(valueOf('supplier.ico')),
      name: valueOf('supplier.name'),
      registration: valueOf('supplier.registration'),
      street: valueOf('supplier.street'),
      web: valueOf('supplier.web'),
      zip: valueOf('supplier.zip'),
    },
    vatNote: valueOf('invoice.vatNote'),
  }
  return { issuer, problems }
}
