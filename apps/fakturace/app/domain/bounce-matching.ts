import type { Bounce } from '../gas/mail-bounces.server.ts'
import type { Invoice } from './invoice.ts'

/**
 * Working out which invoice a delivery failure was about.
 *
 * `mail-bounces.server.ts` is explicit that this belongs here: the service returns
 * failures, not verdicts. It reads one mailbox and reports what came back; only this app
 * knows which document went to which address and when.
 *
 * ## Why the number decides and the address only confirms
 *
 * A bounce carries the subject of the message that failed, and every subject this app
 * sends begins `Faktura 20260014` or `Opravená faktura 20260014`. That number is the one
 * thing in a bounce that identifies a document exactly.
 *
 * The address cannot do it alone: an association bills the same school four times a year
 * to the same address, so a failure to `ucetni@…` matches four invoices and marking all
 * four undelivered would be wrong about three of them. Where the address does earn its
 * keep is as a check — a number that matches an invoice sent somewhere else is a
 * coincidence in a subject line, not a bounce, and is dropped.
 *
 * ## What is deliberately not matched
 *
 * A failure with no recoverable number is left alone. It stays visible in the mailbox,
 * where a person can look at it, and that is a better answer than pinning it on whichever
 * invoice happens to share an address — `3b` puts a red tag on the row, and a red tag on
 * the wrong row costs more than a missing one.
 */

/** `Faktura 20260014 — …`, `Opravená faktura ODD20260003 — …`. */
const NUMBER_IN_SUBJECT = /faktura\s+([A-Z]{0,3}\d{6,})/i

export function invoiceNumberFrom(subject: string): string | null {
  return NUMBER_IN_SUBJECT.exec(subject)?.[1] ?? null
}

/**
 * Gmail's one-line summary, cut down to something a row can carry.
 *
 * `3b` prints it as the tag's second line — *"Nedoručeno · adresa neexistuje"* — so it
 * has to be short and it has to be Czech. The snippets are neither: they are English,
 * long, and quote the recipient back. So the common failures are recognised and named,
 * and anything unrecognised falls back to a phrase that promises nothing it cannot keep.
 */
export function describeBounce(snippet: string): string {
  let text = snippet.toLowerCase()

  if (/user unknown|no such user|does not exist|address not found|550 5\.1\.1/.test(text)) {
    return 'adresa neexistuje'
  }
  if (/mailbox full|quota|over quota|insufficient storage/.test(text)) {
    return 'plná schránka'
  }
  if (/spam|blocked|blacklist|policy|rejected due to/.test(text)) {
    return 'příjemce zprávu odmítl'
  }
  if (/domain|dns|host unknown|mx/.test(text)) {
    return 'doména neexistuje'
  }

  return 'e‑mail se vrátil'
}

export type BounceMatch = {
  at: Temporal.PlainDateTime
  invoiceId: string
  reason: string
}

/**
 * Pairs each bounce with the invoice it was about, dropping the ones that cannot be
 * pinned down.
 *
 * Only invoices that actually went out by e-mail are considered. One handed over in
 * person has no send to fail, and a draft has no number to appear in a subject — a match
 * against either would mean the number came from somewhere this app did not send.
 */
export function matchBounces(
  bounces: readonly Bounce[],
  invoices: readonly Invoice[],
): BounceMatch[] {
  let byNumber = new Map<string, Invoice>()
  for (let invoice of invoices) {
    if (invoice.number === null) continue
    if (invoice.sentVia !== 'email') continue
    byNumber.set(invoice.number, invoice)
  }

  let matches: BounceMatch[] = []
  let seen = new Set<string>()

  for (let bounce of bounces) {
    let number = invoiceNumberFrom(bounce.subject)
    if (number === null) continue

    let invoice = byNumber.get(number)
    if (invoice === undefined) continue

    /*
     * The address check. Absent on the bounce is not a mismatch — the service says so
     * outright, and a failure it could not parse an address out of is still a failure
     * about this document.
     */
    if (
      bounce.failedRecipient !== null &&
      bounce.failedRecipient.toLowerCase() !== invoice.deliveryEmail.toLowerCase()
    ) {
      continue
    }

    // One tag per invoice: two failures for the same document say the same thing.
    if (seen.has(invoice.id)) continue
    seen.add(invoice.id)

    matches.push({
      at: Temporal.PlainDateTime.from(bounce.at),
      invoiceId: invoice.id,
      reason: describeBounce(bounce.snippet),
    })
  }

  return matches
}
