import {
  amountCell,
  dayCell,
  type SheetCell,
  textCell,
} from '@vednemesicnik/server-kit/google/sheet-cells.ts'

import { documentHeading } from './document-name.ts'
import type { Invoice } from './invoice.ts'
import { invoiceState, settledOn, settledTotal, stateLabel } from './invoice.ts'
import { compareDocumentNumbers } from './invoice-number.ts'
import type { Hellers } from './public/money.ts'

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
 * The dates and amounts are cells an accountant can sort and sum. Everything else is a text, so a
 * customer's name starting with `=` is no formula and an IČO keeps its leading zero (#942).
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

/** A day, or an empty cell where there is none. */
function date(value: Temporal.PlainDate | null): SheetCell {
  return value === null ? {} : dayCell(value)
}

function amount(value: Hellers): SheetCell {
  return amountCell(value / 100)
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
): SheetCell[][] {
  return invoices
    .filter((invoice) => invoice.number !== null && invoice.status !== 'draft')
    .toSorted((left, right) => compareDocumentNumbers(left.number ?? '', right.number ?? ''))
    .map((invoice) => {
      let paid = settledTotal(invoice.payments)

      return [
        textCell(invoice.number ?? ''),
        textCell(documentHeading(invoice)),
        date(invoice.issueDate),
        date(invoice.dueDate),
        textCell(invoice.customer.name),
        textCell(invoice.customer.identificationNumber),
        amount(invoice.total),
        amount(paid),
        amount(Math.max(0, invoice.total - paid)),
        date(settledOn(invoice.total, invoice.payments)),
        textCell(stateLabel(invoiceState(invoice, today))),
        textCell(invoice.orderNumber),
        textCell(invoice.corrects?.number ?? ''),
        date(invoice.writeOff?.on ?? null),
      ]
    })
}
