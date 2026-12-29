import {
  type PeriodicJob,
  startPeriodicJob,
} from '@vednemesicnik/server-kit/jobs/periodic.server.ts'
import { ignoreErrors, type ReportError } from '@vednemesicnik/server-kit/report.ts'

import type { InvoiceRepository } from './data/invoice-repository.ts'
import { matchBounces } from './domain/bounce-matching.ts'
import type { MailBounces } from './gas/mail-bounces.server.ts'

/**
 * Finding out that an invoice never arrived.
 *
 * Nothing tells this app an e-mail failed. Gmail answers a failure to the mailbox that
 * sent it, so the only way to learn is to sweep that mailbox and match what comes back
 * against what went out — which is what `SCRIPT__Mail__Bounces` and
 * `domain/bounce-matching.ts` do between them, one reading and one deciding.
 *
 * ## Why it polls, and why redundantly
 *
 * The same argument the recurrence tick makes: recording a bounce is idempotent — a
 * document already tagged is not re-tagged — so running more often than necessary costs
 * one request and changes nothing. That buys the sweep out of needing to be exact.
 *
 * A quarter of an hour rather than the tick's hour. A bounce usually lands within seconds
 * of the send, and the person who just pressed *Odeslat e-mailem* is the one who wants to
 * know: an hour later they have moved on, and the invoice sits looking sent.
 */

/** How often the mailbox is swept. Redundant by design — see above. */
const SWEEP_INTERVAL_MS = 15 * 60 * 1000

/**
 * How far back each sweep looks.
 *
 * Comfortably more than the interval, so a missed sweep — a restart, a slow night —
 * catches up rather than leaving a hole. The cost of overlap is re-reading failures
 * already recorded, which the tag absorbs.
 */
const SWEEP_WINDOW_DAYS = 3

export type BounceSweepResult = {
  /** Invoices that gained the `Nedoručeno` tag on this sweep. */
  tagged: string[]
  /** Failures that came back but could not be pinned to an invoice — see the matcher. */
  unmatched: number
}

/**
 * One pass: read the failures, match them, tag what matched.
 *
 * A sweep that cannot reach the service is not an error worth throwing. It answers
 * nothing tagged, and the next one tries again — the mailbox keeps the failures, so
 * nothing is lost by being late.
 */
export async function sweepBounces(
  repository: InvoiceRepository,
  bounces: MailBounces,
  year: number,
): Promise<BounceSweepResult> {
  let answer = await bounces.bounces(SWEEP_WINDOW_DAYS)
  if (!answer.ok) {
    console.error(`Schránku se nepodařilo přečíst: ${answer.message}`)
    return { tagged: [], unmatched: 0 }
  }

  let invoices = await repository.listInvoices(year)
  let matches = matchBounces(answer.bounces, invoices)

  let tagged: string[] = []
  for (let match of matches) {
    let invoice = invoices.find((candidate) => candidate.id === match.invoiceId)
    // Already tagged: the sweep before this one found the same failure. Not news, and
    // not worth a line in the log every quarter of an hour.
    if (invoice?.undelivered != null) continue

    await repository.recordUndelivered(match.invoiceId, { at: match.at, reason: match.reason })
    tagged.push(invoice?.number ?? match.invoiceId)
  }

  return { tagged, unmatched: answer.bounces.length - matches.length }
}

export type BounceSweeperOptions = {
  bounces: MailBounces
  intervalMs?: number
  repository: InvoiceRepository
  /** Which year's invoices are swept against. Overridable so a test can pin it. */
  year?: number
  reportError?: ReportError
}

/**
 * Starts the sweep.
 *
 * The first pass runs immediately: a process restarted right after a send should not
 * leave the failure undiscovered for the rest of the interval.
 *
 * A failing pass is logged and reported, for the reason the recurrence tick gives —
 * a transient mailbox error must not take the whole application down with it.
 */
export function startBounceSweeper(options: BounceSweeperOptions): PeriodicJob {
  let {
    bounces,
    intervalMs = SWEEP_INTERVAL_MS,
    repository,
    year,
    reportError = ignoreErrors,
  } = options

  async function sweep(): Promise<void> {
    let result = await sweepBounces(repository, bounces, year ?? Temporal.Now.plainDateISO().year)
    if (result.tagged.length > 0) {
      console.log(`Nedoručeno: ${result.tagged.join(', ')}.`)
    }
  }

  return startPeriodicJob(sweep, {
    failure: 'Sběr nedoručených e-mailů selhal.',
    intervalMs,
    reportError,
  })
}
