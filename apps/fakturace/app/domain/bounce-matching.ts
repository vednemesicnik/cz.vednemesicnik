import type { Bounce } from '../gas/mail-bounces.server.ts'
import { pragueTimeOf } from './dates.ts'
import type { Invoice } from './invoice.ts'

/**
 * Working out which invoice a delivery failure was about.
 *
 * `mail-bounces.server.ts` is explicit that this belongs here: the service returns
 * failures, not verdicts. It reads one mailbox and reports what came back; only this app
 * knows which document went to which address and when.
 *
 * ## The number first, then the address with the time
 *
 * A failure comes under a subject of its own. Some mail servers quote the subject of the message
 * that failed, and every subject this app sends carries the document's number, which identifies it
 * exactly. Gmail quotes nothing: its _Delivery Status Notification (Failure)_ says only the
 * address.
 *
 * The address alone cannot decide: an association bills the same school four times a year to the
 * same address, and marking all four undelivered would be wrong about three of them. A failure
 * comes back within days, though, so it is about the one invoice e-mailed to that address in the
 * days before it. Two of them make it undecidable again.
 *
 * ## What is deliberately not matched
 *
 * A failure that fits no invoice, or more than one, is left alone. It stays visible in the
 * mailbox, where a person can look at it, and that is a better answer than a guess — `3b` puts a
 * red tag on the row, and a red tag on the wrong row costs more than a missing one.
 */

/** `Faktura 20260014 — …`, `Opravená faktura 20260014 — …`, `Opravný doklad ODD20260003 — …`. */
const NUMBER_IN_SUBJECT = /(?:faktura|doklad)\s+([A-Z]{0,3}\d{6,})/i

/** Gmail still tries to deliver it, and reports the failure on its own when it gives up. */
const DELAYED = /\(delay\)/i

/** How long a mail server goes on trying before it reports a failure, with a day to spare. */
export const LONGEST_RETURN = Temporal.Duration.from({ days: 6 })

/**
 * How much earlier than the recorded send a failure of it may come: the send is recorded once the
 * mail service has answered, on a clock rounded to the minute. One recorded later than that, after
 * an answer was lost and somebody pressed the button again, leaves its failure unmatched.
 */
const RECORDED_LATE_BY = Temporal.Duration.from({ minutes: 2 })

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

/** When this app last e-mailed the customer about the invoice; a send recorded by hand is not its. */
function lastEmailedAt(invoice: Invoice): Temporal.PlainDateTime | null {
  let emailed = invoice.history.findLast(
    ({ channel, kind, occurredOn }) =>
      (kind === 'sent' || kind === 'reminded') && channel === 'email' && occurredOn === null,
  )
  return emailed?.at ?? null
}

/** Whether the failure is older than the latest e-mail, whose own fate it says nothing about. */
function isOutdated(at: Temporal.PlainDateTime, emailedAt: Temporal.PlainDateTime | null): boolean {
  return (
    emailedAt !== null &&
    Temporal.PlainDateTime.compare(at, emailedAt.subtract(RECORDED_LATE_BY)) < 0
  )
}

/** The one invoice e-mailed to that address in the days before the failure, if there is just one. */
function invoiceByAddress(
  address: string,
  at: Temporal.PlainDateTime,
  invoices: readonly Invoice[],
): Invoice | undefined {
  let emailed = invoices.filter((invoice) => {
    let emailedAt = lastEmailedAt(invoice)
    return (
      emailedAt !== null &&
      isSentTo(invoice, address) &&
      !isOutdated(at, emailedAt) &&
      Temporal.PlainDateTime.compare(emailedAt, at.subtract(LONGEST_RETURN)) >= 0
    )
  })
  return emailed.length === 1 ? emailed[0] : undefined
}

function isSentTo(invoice: Invoice, address: string): boolean {
  return invoice.deliveryEmail.toLowerCase() === address.toLowerCase()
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
  let emailed = invoices.filter(({ number, sentVia }) => number !== null && sentVia === 'email')
  let byNumber = new Map(emailed.map((invoice) => [invoice.number, invoice]))

  let matches: BounceMatch[] = []
  let seen = new Set<string>()

  for (let { at: instant, failedRecipient, snippet, subject } of bounces) {
    if (DELAYED.test(subject)) continue

    let at = pragueTimeOf(instant)
    let number = invoiceNumberFrom(subject)
    let invoice: Invoice | undefined
    if (number !== null) invoice = byNumber.get(number)
    else if (failedRecipient !== null) invoice = invoiceByAddress(failedRecipient, at, emailed)
    if (invoice === undefined) continue

    /*
     * A number that matches an invoice sent somewhere else is a copy's failure or a coincidence.
     * An address absent on the bounce is not a mismatch: a failure the service could not read an
     * address out of is still a failure about this document.
     */
    if (failedRecipient !== null && !isSentTo(invoice, failedRecipient)) continue
    if (isOutdated(at, lastEmailedAt(invoice))) continue

    // One tag per invoice: two failures for the same document say the same thing.
    if (seen.has(invoice.id)) continue
    seen.add(invoice.id)

    matches.push({ at, invoiceId: invoice.id, reason: describeBounce(snippet) })
  }

  return matches
}
