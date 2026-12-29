import { fileInvoiceDocument } from './actions/invoices/document-filing.ts'
import { renderInvoiceDocumentHtml } from './actions/invoices/invoice-document.server.tsx'
import type { InvoiceRepository } from './data/invoice-repository.ts'
import type { SignatureStore } from './data/signatures.server.ts'
import { today } from './domain/dates.ts'
import type { Invoice } from './domain/invoice.ts'
import { SCHEDULER } from './domain/recurrence.ts'
import type { InvoicePdf } from './gas/invoice-pdf.server.ts'
import { defaultInvoicePdf } from './middleware/documents.server.ts'

/**
 * The thing that makes a standing order more than a saved form.
 *
 * `runDueRecurrences` writes the invoices that are due, and this is what calls it with nobody
 * at a screen.
 *
 * ## Why a plain interval and not a run at midnight
 *
 * The tick is idempotent per scheduled date — `dueIssueDate` returns null once
 * `lastIssuedOn` has moved onto the date — so running it more often than necessary
 * costs one query per plan and changes nothing. That buys the schedule out of every
 * problem that makes "fire at 00:00" fiddly: a process restarted at noon, a laptop that
 * was asleep at midnight, the two days a year the clocks move, and the arithmetic of
 * "when is the next midnight in Europe/Prague" all stop mattering. An hourly tick that
 * is allowed to be redundant is more reliable than a daily one that has to be exact.
 *
 * A missed day is not a backlog either: `dueIssueDate` owes at most the most recent
 * scheduled date, so a server that was off for a week issues one invoice, not five.
 *
 * ## Delivery is deliberately not here
 *
 * The invoices this leaves behind are issued but unsent, which is the app's existing
 * "K odeslání" state and the filter the invoice list already offers. Sending them is a
 * second act performed by a person from the invoice's own page — see `send-page.tsx`,
 * which argues that the message should leave the operator's own mail client. When the
 * app grows a delivery pipeline of its own, it belongs between the tick and the log
 * line below, not inside the repository.
 */

/** How often the schedule is checked. Redundant by design — see above. */
const TICK_INTERVAL_MS = 60 * 60 * 1000

export type RecurrenceTickResult = {
  /** Left for somebody to look at: the plan asks for it, or the customer is incomplete. */
  drafted: Invoice[]
  /** Numbered and ready to send. */
  issued: Invoice[]
  /** The day the tick ran for, which is not necessarily the day the invoices are dated. */
  on: Temporal.PlainDate
}

/**
 * One pass over every plan, split by what the scheduler actually left behind.
 *
 * The split is the caller's whole interest: an issued invoice is waiting on a person to
 * send it, a draft is waiting on somebody to finish it or fix the customer. Both come
 * back from one call, and telling them apart by status here saves every caller from
 * knowing that a scheduler-made draft is the "missing details" case.
 */
export async function runRecurrenceTick(
  repository: InvoiceRepository,
  on: Temporal.PlainDate,
): Promise<RecurrenceTickResult> {
  let written = await repository.runDueRecurrences(on)

  return {
    drafted: written.filter((invoice) => invoice.status === 'draft'),
    issued: written.filter((invoice) => invoice.status !== 'draft'),
    on,
  }
}

/**
 * Files the PDF for every invoice the tick issued.
 *
 * `7a` puts the render inside issuing, and a standing order issues without anybody at
 * a screen — so without this, exactly the invoices nobody watched would be the ones
 * with no document behind them.
 *
 * Each is filed on its own and a failure is logged rather than thrown: one invoice the
 * converter choked on must not cost the other four their documents. What it leaves
 * behind is an issued invoice awaiting a re-render, which is the same state a failed
 * render leaves on the request path.
 */
export async function fileIssuedDocuments(
  repository: InvoiceRepository,
  issued: readonly Invoice[],
  pdf: InvoicePdf,
  renderHtml: (invoice: Invoice) => Promise<string>,
): Promise<void> {
  for (let invoice of issued) {
    try {
      let filed = await fileInvoiceDocument({ by: SCHEDULER, invoice, pdf, renderHtml })
      await repository.recordDocumentVersion(invoice.id, filed, SCHEDULER)
    } catch (error) {
      console.error(`Plánovač nezaložil PDF faktury ${invoice.number ?? invoice.id}.`, error)
    }
  }
}

export type RecurrenceSchedulerOptions = {
  /** Overridable so a test does not have to wait an hour. */
  intervalMs?: number
  /** The service the issued invoices are filed through. */
  pdf?: InvoicePdf
  /** Injected rather than imported, so the process and its tests share one store. */
  repository: InvoiceRepository
  /** The images the issued documents are signed with. */
  signatures: SignatureStore
}

/**
 * Starts the schedule and returns the function that stops it.
 *
 * The first tick runs immediately rather than after the first interval: a process that
 * starts at 08:00 on the 1st should not wait until 09:00 to write the invoice the plan
 * promised for that morning.
 *
 * A failing tick is logged and swallowed. The alternative — an unhandled rejection that
 * takes the process down — would turn a transient database error into an outage of the
 * whole application, and the next tick is an hour away in any case.
 */
export function startRecurrenceScheduler(options: RecurrenceSchedulerOptions): () => void {
  let { intervalMs = TICK_INTERVAL_MS, pdf = defaultInvoicePdf(), repository, signatures } = options

  async function tick(): Promise<void> {
    try {
      let result = await runRecurrenceTick(repository, today())
      // Between the tick and the log line, which is where the file comment has always
      // said this kind of thing belongs.
      await fileIssuedDocuments(repository, result.issued, pdf, (invoice) =>
        renderInvoiceDocumentHtml(invoice, signatures),
      )
      report(result)
    } catch (error) {
      console.error('Plánovač opakovaných faktur selhal.', error)
    }
  }

  void tick()
  let timer = setInterval(() => void tick(), intervalMs)

  // The HTTP server is what keeps this process alive; the schedule should not extend
  // its life by an hour on shutdown.
  timer.unref()

  return () => clearInterval(timer)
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
