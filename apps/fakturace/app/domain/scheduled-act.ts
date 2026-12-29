import type { Customer } from './customer.ts'
import { isReadyToInvoice } from './customer.ts'
import type { RefusedSigner } from './invoice.ts'
import type { PersonId } from './person.ts'
import type { RecurrencePlan } from './recurrence.ts'

/**
 * Where the person who signs for the association stands: in one of the access groups, in none of
 * them, or not known while the membership service does not answer.
 */
export type SignerStanding = 'member' | RefusedSigner['standing']

/** The answer about one person, so that it counts for nobody appointed while it was asked for. */
export type SignerCheck = { personId: PersonId; standing: SignerStanding }

/** What the scheduler does with a rule whose day has come. */
export type ScheduledAct =
  /** A draft, and why it was not issued. */
  | { detail: string; kind: 'draft'; signer: RefusedSigner | null }
  | { kind: 'issue' }
  /** Nothing is written yet; `since` is when the rule first waited. */
  | { kind: 'wait'; since: Temporal.Instant }

/**
 * How long an invoice waits for the signer's check before a draft is left: a day, so that an
 * evening's outage of the membership service issues late and leaves nobody work.
 */
export const SIGNER_WAIT = Temporal.Duration.from({ hours: 24 })

const DRAFT_WANTED = 'pravidlo mělo vytvořit jen koncept'
const ADDRESS_MISSING = 'chyběla adresa odběratele'

/**
 * What the day produces for this customer, under this signer.
 *
 * Nothing is issued under somebody who is in no access group, since they may have left, nor to a
 * customer whose billing details are missing: a draft waits for a person instead. What is missing
 * is `missingBillingDetails` and nothing else, the check the invoice form refuses on.
 *
 * @param signer Who signs for the association, `null` while nobody is appointed. The invoice is then
 *   issued without a name, as an unsigned invoice is the lesser failure.
 */
export function scheduledAct({
  at,
  customer,
  plan,
  signer,
}: {
  at: Temporal.Instant
  customer: Customer
  plan: RecurrencePlan
  signer: { name: string; standing: SignerStanding } | null
}): ScheduledAct {
  if (plan.outcome === 'draft') return { detail: DRAFT_WANTED, kind: 'draft', signer: null }

  let refused: RefusedSigner | null =
    signer === null || signer.standing === 'member'
      ? null
      : { name: signer.name, standing: signer.standing }

  if (!isReadyToInvoice(customer)) {
    return { detail: ADDRESS_MISSING, kind: 'draft', signer: refused }
  }
  if (refused === null) return { kind: 'issue' }

  if (refused.standing === 'unverified') {
    let since = plan.waitingSince ?? at
    let hasWaited = Temporal.Instant.compare(at, since.add(SIGNER_WAIT)) >= 0
    if (!hasWaited) return { kind: 'wait', since }
  }
  return { detail: '', kind: 'draft', signer: refused }
}
