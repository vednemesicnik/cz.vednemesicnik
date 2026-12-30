import type { JobReport } from '@vednemesicnik/server-kit/jobs/scheduled-job.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import { fileInvoiceDocument } from '../actions/invoices/document-filing.ts'
import { renderInvoiceDocumentHtml } from '../actions/invoices/invoice-document.server.tsx'
import type { AskSignerStanding } from '../auth/signer-standing.server.ts'
import { type InvoiceRepository, isRepositoryError } from '../data/invoice-repository.ts'
import type { SignatureStore } from '../data/signatures.server.ts'
import { TIMEZONE } from '../domain/dates.ts'
import type { Invoice } from '../domain/invoice.ts'
import { SCHEDULER } from '../domain/recurrence.ts'
import type { SignerCheck } from '../domain/scheduled-act.ts'
import type { InvoicePdf } from '../gas/invoice-pdf.server.ts'
import { type StandingOrdersRun, writeStandingOrdersRun } from './standing-orders-run.ts'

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
 * ## Who signs is asked about first
 *
 * An invoice goes out under the person who signs for the association only while they are in one of
 * the access groups. The membership service is asked before the transaction, which holds the only
 * connection, and only when there is something to issue. While it does not answer, the due invoices
 * wait and the run counts as failed (`domain/scheduled-act.ts` has how long).
 *
 * ## Delivery is deliberately not here
 *
 * The invoices this leaves behind are issued but unsent, which is the app's existing
 * "K odeslání" state and the filter the invoice list already offers. Sending them is a
 * second act performed by a person from the invoice's own page.
 */

export type RecurrenceTickResult = {
  /** Left for somebody to look at; the first line of each one's history says why. */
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
  options?: { at?: Temporal.Instant; signer?: SignerCheck | null },
): Promise<RecurrenceTickResult> {
  let written = await repository.runDueRecurrences(on, options)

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
  for (let { id, number } of await repository.listUnfiledRecurringInvoices()) {
    try {
      /* Read again: the renders before this one took seconds, and an edit files the document. */
      let invoice = await repository.getInvoice(id)
      if (invoice === null || invoice.versions.length > 0) continue
      let filed = await fileInvoiceDocument({ by: SCHEDULER, invoice, pdf, renderHtml })
      await repository.recordMissingDocument(id, filed, SCHEDULER)
    } catch (error) {
      console.error(`Plánovač nezaložil PDF faktury ${number ?? id}.`, error)
      if (!isRepositoryError(error)) reportError(error, 'jobs')
      unfiled.push(number ?? id)
    }
  }
  return unfiled
}

export type StandingOrders = {
  askSignerStanding: AskSignerStanding
  /** The service the documents are filed through. */
  pdf: InvoicePdf
  reportError: ReportError
  repository: InvoiceRepository
  /** The images the issued documents are signed with. */
  signatures: SignatureStore
}

/**
 * How many of the drafts were left because of who signs, by the reason. One left at once for its
 * missing address waited for no check, so an unverified signer is not why it is there.
 */
function countSignerDrafts(drafted: readonly Invoice[]): StandingOrdersRun['drafts'] {
  let drafts = { outside: 0, unverified: 0 }
  for (let { history } of drafted) {
    let [created] = history
    let signer = created?.signer ?? null
    if (signer === null || (signer.standing === 'unverified' && created?.detail !== '')) continue
    drafts[signer.standing] += 1
  }
  return drafts
}

/**
 * The job: a run that leaves an invoice without its document, or waiting for the signer's check, is
 * a failed one that says so.
 */
export async function runStandingOrders(
  { askSignerStanding, pdf, reportError, repository, signatures }: StandingOrders,
  at: Temporal.Instant,
): Promise<JobReport> {
  let on = at.toZonedDateTimeISO(TIMEZONE).toPlainDate()
  let person = await repository.findDueSigner(on)
  let signer =
    person === null
      ? null
      : { personId: person.id, standing: await askSignerStanding(person.email) }
  let result = await runRecurrenceTick(repository, on, { at, signer })
  report(result)

  let isWaiting =
    signer?.standing === 'unverified' &&
    (await repository.listRecurrencePlans()).some(({ waitingSince }) => waitingSince !== null)
  let waitsFor = isWaiting ? (person?.displayName ?? null) : null

  let unfiled = await fileMissingDocuments(
    repository,
    pdf,
    (invoice) => renderInvoiceDocumentHtml(invoice, signatures),
    reportError,
  )
  let errors = [
    unfiled.length === 0 ? null : `No PDF was filed for ${unfiled.join(', ')}`,
    waitsFor === null ? null : 'The membership of the signer could not be checked',
  ].filter((error) => error !== null)
  return {
    error: errors.length === 0 ? null : errors.join('; '),
    summary: writeStandingOrdersRun({
      drafts: countSignerDrafts(result.drafted),
      unfiled,
      waitsFor,
    }),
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
    console.log(`Plánovač nechal ${describe(result.drafted)} jako koncept — důvod je v historii.`)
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
