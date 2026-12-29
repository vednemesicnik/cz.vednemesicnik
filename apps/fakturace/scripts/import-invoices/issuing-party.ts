import type { IssuingParty } from '../../app/domain/invoice.ts'
import { restoreIco } from './billed-party.ts'
import type { Finding } from './finding.ts'
import type { SheetRow } from './sheet-table.ts'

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
  let values = new Map(rows.map(({ cells }) => [cells['Klíč'] ?? '', cells['Hodnota'] ?? '']))
  let valueOf = (key: string) => {
    let value = values.get(key)
    if (value === undefined) {
      problems.push({ column: 'Klíč', message: `${key} is missing.`, sheet: 'Nastavení' })
    }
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
