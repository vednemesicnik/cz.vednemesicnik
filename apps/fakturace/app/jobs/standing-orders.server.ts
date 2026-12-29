import type { JobReport } from '@vednemesicnik/server-kit/jobs/scheduled-job.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import { fileInvoiceDocument } from '../actions/invoices/document-filing.ts'
import { renderInvoiceDocumentHtml } from '../actions/invoices/invoice-document.server.tsx'
import { type InvoiceRepository, isRepositoryError } from '../data/invoice-repository.ts'
import type { SignatureStore } from '../data/signatures.server.ts'
import { TIMEZONE } from '../domain/dates.ts'
import type { Invoice } from '../domain/invoice.ts'
import { SCHEDULER } from '../domain/recurrence.ts'
import type { InvoicePdf } from '../gas/invoice-pdf.server.ts'
import { writeStandingOrdersRun } from './standing-orders-run.ts'

/**
 * The thing that makes a standing order more than a saved form: it writes the invoices that are
 * due with nobody at a screen, and files their documents.
 *
 * ## Why every hour and not once at midnight
 *
 * A run is idempotent per scheduled date — `dueIssueDate` returns null once `lastIssuedOn` has
 * moved onto the date — so running it more often than necessary costs one query per plan and
 * changes nothing. A missed day is not a backlog either: `dueIssueDate` owes at most the most
 * recent scheduled date, so a server that was off for a week issues one invoice, not five.
 *
 * ## A run that died halfway
 *
 * The number, the invoice and the plan's date are one transaction, so a run that dies in it has
 * written nothing and the next one issues the invoice. One that dies after it leaves an invoice
 * without a document, and nobody is there to notice. So a run files every document the scheduler's
 * invoices miss, not only those of the invoices it has just issued.
 *
 * ## Delivery is deliberately not here
 *
 * The invoices this leaves behind are issued but unsent, which is the app's existing
 * "K odeslání" state and the filter the invoice list already offers. Sending them is a
 * second act performed by a person from the invoice's own page.
 */

export type RecurrenceTickResult = {
  /** Left for somebody to look at: the plan asks for it, or the customer is incomplete. */
  drafted: Invoice[]
  /** Numbered and ready to send. */
  issued: Invoice[]
}

/**
 * One pass over every plan, split by what the scheduler actually left behind.
 *
 * The split is the caller's whole interest: an issued invoice is waiting on a person to
 * send it, a draft is waiting on somebody to finish it or fix the customer.
 */
export async function runRecurrenceTick(
  repository: InvoiceRepository,
  on: Temporal.PlainDate,
): Promise<RecurrenceTickResult> {
  let written = await repository.runDueRecurrences(on)

  return {
    drafted: written.filter((invoice) => invoice.status === 'draft'),
    issued: written.filter((invoice) => invoice.status !== 'draft'),
  }
}

/**
 * Files the document of every invoice the scheduler issued that has none.
 *
 * Each is filed on its own: one invoice the converter choked on must not cost the other four their
 * documents. A refusal of the service is logged, anything else is a bug and reported too.
 *
 * @returns The numbers of the invoices that still have none.
 */
export async function fileMissingDocuments(
  repository: InvoiceRepository,
  pdf: InvoicePdf,
  renderHtml: (invoice: Invoice) => Promise<string>,
  reportError: ReportError,
): Promise<string[]> {
  let unfiled: string[] = []
  for (let { id } of await repository.listUnfiledRecurringInvoices()) {
    /* Read again: a render takes seconds, and somebody may have edited this one meanwhile, which
       files its document. */
    let invoice = await repository.getInvoice(id)
    if (invoice === null || invoice.versions.length > 0) continue
    try {
      let filed = await fileInvoiceDocument({ by: SCHEDULER, invoice, pdf, renderHtml })
      await repository.recordDocumentVersion(id, filed, SCHEDULER)
    } catch (error) {
      console.error(`Plánovač nezaložil PDF faktury ${invoice.number ?? id}.`, error)
      if (!isRepositoryError(error)) reportError(error, 'jobs')
      unfiled.push(invoice.number ?? id)
    }
  }
  return unfiled
}

export type StandingOrders = {
  /** The service the documents are filed through. */
  pdf: InvoicePdf
  reportError: ReportError
  repository: InvoiceRepository
  /** The images the issued documents are signed with. */
  signatures: SignatureStore
}

/** The job: an invoice left without its document is a failed run that names it. */
export async function runStandingOrders(
  { pdf, reportError, repository, signatures }: StandingOrders,
  at: Temporal.Instant,
): Promise<JobReport> {
  let result = await runRecurrenceTick(repository, at.toZonedDateTimeISO(TIMEZONE).toPlainDate())
  report(result)

  let unfiled = await fileMissingDocuments(
    repository,
    pdf,
    (invoice) => renderInvoiceDocumentHtml(invoice, signatures),
    reportError,
  )
  return {
    error: unfiled.length === 0 ? null : `No PDF was filed for ${unfiled.join(', ')}`,
    summary: writeStandingOrdersRun({ unfiled }),
  }
}

/**
 * Says what happened, and stays quiet when nothing did.
 *
 * A line per hour saying "nothing due" would bury the one line a month that matters,
 * and the question this log exists to answer is "did the invoice go out on the 1st".
 */
function report(result: RecurrenceTickResult): void {
  if (result.issued.length === 0 && result.drafted.length === 0) return

  if (result.issued.length > 0) {
    console.log(
      `Plánovač vystavil ${describe(result.issued)} — k odeslání: ${numbers(result.issued)}.`,
    )

    /*
     * Said here because there is nobody to tell at four in the morning, and the invoice
     * goes out either way — an unsigned document is the lesser failure, but it is still one
     * somebody has to notice and fix on Nastavení.
     */
    let unsigned = result.issued.filter((invoice) => invoice.issuer.signature === null)
    if (unsigned.length > 0) {
      console.log(
        `Plánovač vystavil ${describe(unsigned)} bez podpisu — Za spolek podepisuje nikoho nejmenuje, nebo ten účet podpis nemá.`,
      )
    }
  }

  if (result.drafted.length > 0) {
    console.log(
      `Plánovač nechal ${describe(result.drafted)} jako koncept — chybí údaje, nebo si to pravidlo přeje.`,
    )
  }
}

function describe(invoices: readonly Invoice[]): string {
  if (invoices.length === 1) return '1 fakturu'
  if (invoices.length < 5) return `${invoices.length} faktury`
  return `${invoices.length} faktur`
}

function numbers(invoices: readonly Invoice[]): string {
  return invoices.map((invoice) => invoice.number ?? invoice.id).join(', ')
}
