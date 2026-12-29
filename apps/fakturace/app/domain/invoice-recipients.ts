import type { Customer } from './customer.ts'
import type { Invoice, Settings } from './invoice.ts'

/**
 * Who gets the e-mail — the whole answer, in one place.
 *
 * `8b` is emphatic about the shape rather than the contents: *"Kdo tenhle e-mail dostane"
 * má v okně jednu odpověď, ne dvě poloviny.* The screen used to ask that question twice —
 * a copy address on the customer's card, and a *Kopie mně — Ano/Ne* switch — and the two
 * halves never appeared together. So the field lists **every address that will receive
 * it, whatever it came from**, and this is what builds that list.
 *
 * ## Two copies, two sides
 *
 * - **From the customer's card** (`ccEmail`) — the second person on their side, typically
 *   the head teacher beside the bookkeeper.
 * - **Ours** (`supplier.email`) — the copy that lands in our own mailbox.
 *
 * Both are real needs and both stay. What they are not is interchangeable, which is why
 * each copy carries where it came from: the screen labels them, and turning one off
 * permanently happens in a different place for each.
 *
 * ## Removing one is not a decision about anybody
 *
 * A copy taken off with the × applies to **this one send** and propagates nowhere. `8b`:
 * *"okno je jednorázová věc, karta je trvalá."* Forwarding one invoice to a colleague
 * must not quietly rewrite the customer's record, and the reverse — editing the card from
 * a send window — is the kind of side effect nobody goes looking for.
 */

export type CopySource = 'customer' | 'us'

export type Copy = {
  address: string
  /** Where it came from, so the screen can label it and say where to change it. */
  source: CopySource
}

export type Recipients = {
  /**
   * The copies, in the order the screen shows them: the customer's first.
   *
   * Theirs before ours because the list answers "who on the other side sees this", and
   * our own copy is bookkeeping.
   */
  copies: Copy[]
  /**
   * The one address the document is addressed to.
   *
   * Empty when the customer has none — the screen refuses to send and offers the record
   * instead. Only this address decides `Nedoručeno`; see `undeliveredAddresses`.
   */
  to: string
}

function clean(address: string | undefined | null): string {
  return (address ?? '').trim()
}

/**
 * Everyone who would receive this invoice as things stand, before anyone edits the list.
 *
 * A copy that repeats an address already on the list is dropped: a customer whose copy
 * address is the same as their main one gets one e-mail, not two, and the list must not
 * claim otherwise. The comparison is case-insensitive, because mail is.
 */
export function deliveryRecipients(
  invoice: Invoice,
  customer: Customer | null,
  settings: Settings,
): Recipients {
  let to = clean(invoice.deliveryEmail)
  let seen = new Set([to.toLowerCase()].filter((address) => address !== ''))

  let copies: Copy[] = []
  for (let candidate of [
    { address: clean(customer?.ccEmail), source: 'customer' as const },
    { address: clean(settings.supplier.email), source: 'us' as const },
  ]) {
    if (candidate.address === '') continue
    if (seen.has(candidate.address.toLowerCase())) continue

    seen.add(candidate.address.toLowerCase())
    copies.push(candidate)
  }

  return { copies, to }
}

/**
 * The copies left after the person took some off with the ×.
 *
 * `removed` is what the form posted, so an address the screen never offered cannot be
 * smuggled in — this only ever takes away.
 */
export function keptCopies(copies: readonly Copy[], removed: readonly string[]): Copy[] {
  let dropped = new Set(removed.map((address) => address.toLowerCase()))
  return copies.filter((copy) => !dropped.has(copy.address.toLowerCase()))
}

/**
 * What the history says the message went to.
 *
 * `8b`: *"Kdo zprávu dostal, se zapisuje do historie dokladu včetně kopií."* Months later
 * this is the only record of who was in a position to act on the invoice, and leaving the
 * copies out would make a document look like it went to one person when three saw it.
 */
export function recipientLine(recipients: Recipients): string {
  if (recipients.to === '') return ''
  if (recipients.copies.length === 0) return recipients.to

  return `${recipients.to} (kopie: ${recipients.copies.map((copy) => copy.address).join(', ')})`
}

/**
 * The addresses whose failure means the invoice did not arrive.
 *
 * Only the one in *Komu*. `8b` draws that line explicitly: *"nedoručení kopie se hlásí,
 * ale stav dokladu na Nedoručeno nepřepíná — o tom rozhoduje jen adresa v Komu."*
 *
 * The reason is what the tag is for. It says the **customer** does not have the invoice,
 * and a head teacher's full mailbox says nothing about whether the bookkeeper got it —
 * putting a red row on that would send somebody to fix an address that was never the
 * problem.
 */
export function undeliveredAddresses(recipients: Recipients): string[] {
  return recipients.to === '' ? [] : [recipients.to]
}
