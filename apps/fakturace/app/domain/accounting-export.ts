import { documentHeading } from './document-name.ts'
import type { Invoice } from './invoice.ts'
import { invoiceState, settledOn, settledTotal, stateLabel } from './invoice.ts'
import { compareDocumentNumbers } from './invoice-number.ts'
import { formatAmount } from './public/money.ts'

/**
 * The accountant's view of a year, as rows.
 *
 * The one artefact this app deliberately shares outside itself. It is **one-way and
 * read-only**: the spreadsheet is written from the database and never read back, because
 * a sheet somebody can edit is a sheet where a deleted row silently changes what an
 * invoice says — which is the whole reason the data stopped living in one.
 *
 * ## Why this is a domain module and not part of the service
 *
 * What belongs in the export, and what each column means, is a decision about the books.
 * The service that carries it to Google knows about rows and a spreadsheet id. Keeping
 * the two apart is what lets this be argued about — and tested — without a Google project.
 *
 * ## What is in it, and what is not
 *
 * **Drafts are not.** A draft has no number, no fixed amount and no legal existence; it is
 * somebody's unfinished sentence. Putting one in front of an accountant invites a question
 * about a document that may never exist.
 *
 * **Cancelled documents are.** A voided number is exactly what an accountant needs to see:
 * a gap in a number series is a question, and *Storno* is the answer to it. The same goes
 * for a written-off receivable — the document stands, the money did not arrive, and both
 * facts are columns here.
 *
 * Everything is a string, formatted the way a Czech accountant reads it, because a
 * spreadsheet cell has no types worth relying on and a date that arrives as a number is a
 * date somebody has to un-format before they can use it.
 */

export const ACCOUNTING_EXPORT_HEADER = [
  'Číslo dokladu',
  'Typ',
  'Vystaveno',
  'Splatnost',
  'Odběratel',
  'IČO',
  'Částka',
  'Zaplaceno',
  'Zbývá',
  'Uhrazeno dne',
  'Stav',
  'Objednávka',
  'Opravuje',
  'Odepsáno dne',
] as const

/**
 * The columns the sheet may parse: the dates and amounts an accountant sorts and sums.
 *
 * Every other cell goes in as text, so a customer name starting with `=` does not run as a
 * formula and an IČO keeps its leading zero (#942).
 */
export const ACCOUNTING_EXPORT_PARSED_COLUMNS = [
  'Vystaveno',
  'Splatnost',
  'Částka',
  'Zaplaceno',
  'Zbývá',
  'Uhrazeno dne',
  'Odepsáno dne',
] as const satisfies readonly (typeof ACCOUNTING_EXPORT_HEADER)[number][]

/** cs-CZ, `d. m. yyyy` — what the header row promises and the sheet displays. */
function date(value: Temporal.PlainDate | null): string {
  return value === null ? '' : value.toLocaleString('cs-CZ')
}

/**
 * One row per document, newest number last.
 *
 * The order is the number series, not the issue date: an accountant reads down a series
 * looking for the gap, and back-dating at issue means the two orders are not the same.
 */
export function accountingExportRows(
  invoices: readonly Invoice[],
  today: Temporal.PlainDate,
): string[][] {
  return invoices
    .filter((invoice) => invoice.number !== null && invoice.status !== 'draft')
    .toSorted((left, right) => compareDocumentNumbers(left.number ?? '', right.number ?? ''))
    .map((invoice) => {
      let paid = settledTotal(invoice.payments)

      return [
        invoice.number ?? '',
        documentHeading(invoice),
        date(invoice.issueDate),
        date(invoice.dueDate),
        invoice.customer.name,
        invoice.customer.identificationNumber,
        formatAmount(invoice.total),
        formatAmount(paid),
        formatAmount(Math.max(0, invoice.total - paid)),
        date(settledOn(invoice.total, invoice.payments)),
        stateLabel(invoiceState(invoice, today)),
        invoice.orderNumber,
        invoice.corrects?.number ?? '',
        date(invoice.writeOff?.on ?? null),
      ]
    })
}
