import type { JobReport } from '@vednemesicnik/server-kit/jobs/scheduled-job.ts'

import type { InvoiceRepository } from '../data/invoice-repository.ts'
import { LONGEST_RETURN, matchBounces } from '../domain/bounce-matching.ts'
import { TIMEZONE } from '../domain/dates.ts'
import type { MailBounces } from '../gas/mail-bounces.server.ts'

/**
 * Finding out that an invoice never arrived.
 *
 * Nothing tells this app an e-mail failed. Gmail answers a failure to the mailbox that
 * sent it, so the only way to learn is to sweep that mailbox and match what comes back
 * against what went out — which is what `SCRIPT__Mail__Bounces` and
 * `domain/bounce-matching.ts` do between them, one reading and one deciding.
 *
 * Recording a bounce is idempotent, a document already tagged is not re-tagged, so a sweep may run
 * as often as it likes. It is a quarter of an hour: a bounce usually lands within seconds of the
 * send, and the person who just pressed *Odeslat e-mailem* is the one who wants to know.
 */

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
 * The invoices are those e-mailed within the days a failure may still be about, whatever year they
 * were issued in: one sent on New Year's Eve comes back in January.
 *
 * @returns The reason when the mailbox could not be read. Nothing is lost by it: the mailbox
 *   keeps the failures for the next sweep.
 */
export async function sweepBounces(
  repository: InvoiceRepository,
  bounces: MailBounces,
  at: Temporal.Instant,
): Promise<BounceSweepResult | { failed: string }> {
  let answer = await bounces.bounces(SWEEP_WINDOW_DAYS)
  if (!answer.ok) return { failed: `The mailbox was not read: ${answer.error}` }

  let oldest = at
    .toZonedDateTimeISO(TIMEZONE)
    .toPlainDateTime()
    .subtract({ days: SWEEP_WINDOW_DAYS + 1 })
    .subtract(LONGEST_RETURN)
  let invoices = await repository.listInvoicesEmailedSince(oldest)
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

/** The job: a mailbox that is not set up or could not be read is a failed run. */
export async function runBounceSweep(
  { bounces, repository }: { bounces: MailBounces | null; repository: InvoiceRepository },
  at: Temporal.Instant,
): Promise<JobReport | undefined> {
  if (bounces === null) {
    return {
      error: 'GAS_MAIL_BOUNCES_URL and GAS_MAIL_BOUNCES_SECRET are not both set',
      summary: null,
    }
  }

  let result = await sweepBounces(repository, bounces, at)
  if ('failed' in result) return { error: result.failed, summary: null }

  if (result.tagged.length > 0) console.log(`Nedoručeno: ${result.tagged.join(', ')}.`)
  return undefined
}
