import { daysBetween } from './dates.ts'
import type { BillingParty, Invoice, InvoiceDelivery } from './invoice.ts'
import {
  amountOutstanding,
  invoiceState,
  isOutstanding,
  isOverdue,
  isSettled,
  settledOn,
} from './invoice.ts'
import type { Author } from './person.ts'
import type { Hellers, Rounding } from './public/money.ts'

/**
 * A customer, as a record of its own.
 *
 * Customers used to be derived: a name typed on an invoice, deduplicated across the
 * list. That was enough for an autocomplete and nothing else — there was nowhere to
 * keep the copy address, the agreed payment term, or "invoice at the end of term,
 * not as we go", and no way to answer the only question the list is really for:
 * who owes us money.
 *
 * The design's rule for the record still holds, though, and shapes this type:
 * **a customer is not created "in an address book" — it comes into being with the
 * first invoice.** So every field except the name is optional, a half-filled record
 * is a legitimate state that the list marks rather than rejects, and the record is
 * archived rather than deleted, because its invoices must stay findable.
 */

export type CustomerId = string

/**
 * How this customer's invoices normally reach them.
 *
 * The same three the invoice records having actually used, on purpose: a default that
 * could not be one of the real answers would be a default for nothing. This one only
 * proposes — what happened is recorded per document, because the post goes out by e-mail
 * on the week the printer is broken.
 */
export type CustomerDelivery = 'email' | 'in-person' | 'post'

/**
 * How they normally pay. A subset of the ways a payment can be recorded, and the missing
 * one is the point: an offset is how a debt gets settled, never how somebody is asked to
 * settle it.
 */
export type CustomerPayment = 'bank' | 'card' | 'cash'

/**
 * Who touched the record, and when.
 *
 * The design puts *Založeno* and *Změněno* at the bottom of the internal group, and it is
 * the only place in the customer record that answers "since when has it said this" — the
 * question that arrives with "but we always invoiced them at thirty days".
 */
export type CustomerAudit = {
  by: Author
  on: Temporal.PlainDate
}

export type Customer = {
  /** Archived customers stay in the data and drop out of the pickers. */
  archived: boolean
  /** A second recipient on the invoice e-mail — often the head teacher or a board member. */
  ccEmail: string
  city: string
  /**
   * Who to ask, when the invoice needs asking about — "Klára Vzorová".
   *
   * Beside `phone` rather than instead of it: the design prints the two together
   * ("Klára Vzorová, 000 000 002"), and a number with no name attached is the thing nobody
   * dares to dial.
   */
  contactName: string
  /** Null on a record that predates the app keeping track — never a date nobody wrote. */
  created: CustomerAudit | null
  /** Proposed when sending; the invoice records what actually happened. */
  delivery: CustomerDelivery
  /** Overrides the association's default payment term. Null means "use the default". */
  dueDays: number | null
  email: string
  /**
   * Who set the customer up — a school's founding municipality, say. Never printed:
   * the design marks it "nepovinné, jen pro přehled", and it earns its place by
   * explaining who is really behind a payment.
   */
  founder: string
  id: CustomerId
  /**
   * The party's number in the register it is registered in — an IČO, and exactly eight
   * digits when present.
   *
   * Named for what the field is rather than for the one register it holds today: a foreign
   * party has a register number too, and the day this app invoices one, the number goes in
   * here rather than beside it. What stays Czech is everything around it — `isWellFormedIco`
   * counts eight digits and ARES is the only source — because widening those is the foreign
   * invoicing feature itself, not its name.
   *
   * The label the user reads is IČO, on the screen and on the sheet.
   */
  identificationNumber: string
  name: string
  /** Ours, not theirs — never printed. "Invoice after the term ends, not as we go." */
  note: string
  /**
   * How this customer's invoices round off, as the value a new one starts from.
   *
   * A preference rather than a fact about one job — unlike the purchase order, which is
   * why that one is not here. The document keeps its own copy, so changing this never
   * restates what was already billed.
   */
  rounding: Rounding
  /** Proposed when recording money in; what actually arrived is recorded per payment. */
  payment: CustomerPayment
  phone: string
  street: string
  /** VAT number. Captured and printed, but this app issues as a non-VAT payer. */
  taxNumber: string
  /** Null until the record is edited through the app at least once. */
  updated: CustomerAudit | null
  zip: string
}

/**
 * What the customer form supplies.
 *
 * `id` and `archived` are the store's business, and so is the audit: a form that could
 * send its own *Změněno* could send yesterday's, and the whole worth of that line is that
 * nobody typed it.
 */
export type CustomerDraft = Omit<Customer, 'archived' | 'created' | 'id' | 'updated'>

/**
 * A customer complete enough to invoice.
 *
 * The design blocks issuing against an incomplete record and tags it "Chybí údaje"
 * in the list rather than refusing to hold it. What counts as complete is a name and
 * an address, and nothing else.
 *
 * IČO is not in here and cannot be: requiring it "for an organisation" would need to
 * know the legal form, and the only thing the record holds is the IČO itself — see
 * `hasIco`. A private individual legitimately has none, so the check would either
 * refuse a party the association may bill, or never fire at all.
 */
export function missingBillingDetails(
  customer: Pick<BillingParty, 'city' | 'name' | 'street' | 'zip'>,
): string[] {
  let missing: string[] = []

  if (customer.name.trim() === '') missing.push('název')
  if (customer.street.trim() === '') missing.push('ulice')
  if (customer.city.trim() === '') missing.push('obec')
  if (customer.zip.trim() === '') missing.push('PSČ')

  return missing
}

export function isReadyToInvoice(customer: Customer): boolean {
  return missingBillingDetails(customer).length === 0
}

/**
 * What keeps a customer in the system, and therefore out of reach of deletion.
 *
 * *"Smazat jde jen odběratel bez jediné faktury a bez pravidla."* Both halves earn their
 * place: an invoice is an accounting document that has to stay findable, and a rule — even
 * an ended one — is the record of where the invoices it wrote came from. A record that has
 * neither is one somebody typed and never used, and keeping that forever is hoarding.
 *
 * The counts rather than the customer, so the repository can enforce the same rule it
 * shows: the store has to count before it deletes anyway, and a predicate over two
 * numbers cannot drift from the query that fed it. What the refusing screen puts on
 * screen — *"5 faktur, 2 pravidla"* — is the same two numbers, worded by the UI.
 */
export function isDeletable(invoiceCount: number, planCount: number): boolean {
  return invoiceCount === 0 && planCount === 0
}

/**
 * True when the record carries an IČO — and that is all it says.
 *
 * Legal form is not on the record and cannot be derived from this: a podnikající fyzická
 * osoba has an IČO just as a company does, so "has one" spans both, and only "has none"
 * narrows to a private individual. The list names the two groups after the field for that
 * reason (`Odběratel` 4a, `1t`).
 */
export function hasIco(customer: Customer): boolean {
  return customer.identificationNumber.trim() !== ''
}

const DELIVERY_LABELS: Record<CustomerDelivery, string> = {
  email: 'E‑mailem s PDF v příloze',
  'in-person': 'Osobně',
  post: 'Poštou',
}

export function deliveryLabel(delivery: CustomerDelivery): string {
  return DELIVERY_LABELS[delivery]
}

const PAYMENT_LABELS: Record<CustomerPayment, string> = {
  bank: 'Bankovním převodem',
  card: 'Kartou',
  cash: 'Hotově',
}

export function paymentLabel(payment: CustomerPayment): string {
  return PAYMENT_LABELS[payment]
}

const DELIVERIES: CustomerDelivery[] = ['email', 'post', 'in-person']
const PAYMENTS: CustomerPayment[] = ['bank', 'cash', 'card']

/*
 * Read back rather than trusted, and shared by the form and the store on purpose. A value
 * outside the set is not an error anybody can be shown — a select cannot produce one, and
 * a column can hold one only after a hand-edit or a migration — so it falls back to what
 * the record would have been created with today.
 */
export function readDelivery(value: string): CustomerDelivery {
  return DELIVERIES.find((delivery) => delivery === value) ?? 'email'
}

export function readPayment(value: string): CustomerPayment {
  return PAYMENTS.find((payment) => payment === value) ?? 'bank'
}

/**
 * The party as it goes onto a document.
 *
 * Copying rather than referencing is the point: an issued invoice is a tax document
 * and must keep saying what it said when it was issued. Correcting a customer's
 * address next spring must not silently rewrite last year's invoices.
 */
export function toBillingParty(customer: Customer): BillingParty {
  return {
    city: customer.city,
    identificationNumber: customer.identificationNumber,
    name: customer.name,
    street: customer.street,
    taxNumber: customer.taxNumber,
    zip: customer.zip,
  }
}

/**
 * The party of a draft written while the customer's address was not whole, after a change of the
 * record, or null where the draft's own copy stays: it is whole already, or it holds something else
 * than the record did, which somebody typed for this one invoice. The draft follows every change
 * until its address is whole, so correcting the name first does not cut it off.
 */
export function completedBillingParty(
  party: BillingParty,
  former: Customer,
  current: Customer,
): BillingParty | null {
  if (missingBillingDetails(party).length === 0) return null

  let before = toBillingParty(former)
  let after = toBillingParty(current)
  let isCopy = BILLING_FIELDS.every(
    (field) =>
      party[field] === '' || party[field] === before[field] || party[field] === after[field],
  )
  return isCopy ? after : null
}

const BILLING_FIELDS: (keyof BillingParty)[] = [
  'city',
  'identificationNumber',
  'name',
  'street',
  'taxNumber',
  'zip',
]

/**
 * The record as the store takes it back, so one field can be changed without retyping the rest.
 *
 * `updateCustomer` writes a whole draft, which is right for a form — it is the record as the
 * person just typed it. `5d`'s *Zapamatovat u odběratele* is the other kind of write: one value
 * decided somewhere else entirely, with everything around it meant to stay exactly as it was.
 * Spreading over this is what says that, and it cannot leave a field out the way listing them
 * by hand at the call site could.
 */
export function toCustomerDraft(customer: Customer): CustomerDraft {
  let { archived: _archived, created: _created, id: _id, updated: _updated, ...draft } = customer
  return draft
}

/**
 * The customer's route as the document knows it.
 *
 * Three values collapse into two, because `5d` refuses to make the post a route of its
 * own: "Poštu aplikace nezná jako vlastní cestu — kdo posílá obálku, vytiskne." What
 * the app can act on is whether it sends the PDF or hands over paper, and posting is
 * the second one with a walk to the postbox after it.
 */
export function toInvoiceDelivery(delivery: CustomerDelivery): InvoiceDelivery {
  return delivery === 'email' ? 'email' : 'print'
}

/** Name and address on one line, for a list row's second line. */
export function shortAddress(customer: Customer): string {
  return [customer.street, customer.city].filter((part) => part.trim() !== '').join(', ')
}

/**
 * A customer row in the list, with the figures that make the list worth opening.
 *
 * The design is explicit that this list is not an address book — it is a ledger of
 * who owes what — so the read model carries money, not contact details. Two rules
 * from it are encoded here:
 *
 * - a customer with no invoice shows a dash, not a zero. Zero is reserved for the
 *   case where an invoice existed and was cancelled, which is a different fact;
 * - "how long overdue" belongs beside the amount, as its own quiet line.
 */
export type CustomerSummary = {
  customer: Customer
  /** Null when nothing has ever been invoiced — renders as "—", not "0 Kč". */
  invoicedThisYear: Hellers | null
  /** The invoices `invoicedThisYear` adds up. */
  invoiceCountThisYear: number
  lastInvoiceOn: Temporal.PlainDate | null
  /** Whether the last invoice was cancelled, which is why the year total can be zero. */
  lastInvoiceCancelled: boolean
  /** Issued or sent and unpaid. Zero when the customer is square. */
  outstanding: Hellers
  /** What of it is late, or null when nothing is. */
  overdue: OverdueDebt | null
}

/** The part of what a customer owes whose due date has passed. */
export type OverdueDebt = {
  amount: Hellers
  /** Days past the oldest of the due dates. */
  days: number
  invoiceCount: number
  /**
   * The longest late invoice whose state asks for a reminder, or null: one that never arrived or
   * was returned needs another step first.
   */
  toRemind: Invoice | null
}

/**
 * Mean days from issue to payment, or null when nothing has been paid yet.
 *
 * The one number on the customer's page that reveals a habit rather than a fact:
 * a customer who always pays on day 19 of a 14-day term is not late by accident,
 * and knowing that before chasing them is the difference between a reminder and an
 * awkward phone call.
 */
export function averageDaysToPay(invoices: readonly Invoice[]): number | null {
  // The day the *last* part of an invoice arrived, since that is when it stopped
  // being owed. A part payment on time followed by the rest a month late is a
  // customer who pays late, and this must not flatter them.
  let settled = invoices.flatMap((invoice) => {
    if (!isSettled(invoice)) return []

    let on = settledOn(invoice.total, invoice.payments)
    return on === null ? [] : [daysBetween(invoice.issueDate, on)]
  })

  if (settled.length === 0) return null

  return Math.round(settled.reduce((sum, days) => sum + days, 0) / settled.length)
}

/**
 * Rolls a customer's invoices into the list row.
 *
 * Pure, and given every invoice for the customer rather than a query, so the rule
 * for each column lives here in the domain where it can be read and tested, not in
 * whichever store happens to be underneath.
 */
export function summariseCustomer(
  customer: Customer,
  invoices: readonly Invoice[],
  year: number,
  today: Temporal.PlainDate,
): CustomerSummary {
  let invoicedThisYear: Hellers | null = null
  let invoiceCountThisYear = 0
  let lastInvoiceOn: Temporal.PlainDate | null = null
  let lastInvoiceCancelled = false
  let outstanding = 0

  for (let invoice of invoices) {
    if (invoice.status === 'draft') continue

    if (invoice.issueDate.year === year) {
      // Starts at zero the moment any issued invoice exists this year, so a customer
      // whose only invoice was cancelled reads "0 Kč" rather than "—".
      invoicedThisYear ??= 0
      if (invoice.status !== 'cancelled') {
        invoicedThisYear += invoice.total
        invoiceCountThisYear += 1
      }
    }

    if (
      lastInvoiceOn === null ||
      Temporal.PlainDate.compare(invoice.issueDate, lastInvoiceOn) > 0
    ) {
      lastInvoiceOn = invoice.issueDate
      lastInvoiceCancelled = invoice.status === 'cancelled'
    }

    if (isOutstanding(invoice)) {
      // What is still owed, not what was invoiced — a part-paid invoice owes the rest.
      outstanding += amountOutstanding(invoice)
    }
  }

  return {
    customer,
    invoiceCountThisYear,
    invoicedThisYear,
    lastInvoiceCancelled,
    lastInvoiceOn,
    outstanding,
    overdue: overdueDebt(invoices, today),
  }
}

function overdueDebt(invoices: readonly Invoice[], today: Temporal.PlainDate): OverdueDebt | null {
  let late = invoices
    .filter((invoice) => isOutstanding(invoice) && isOverdue(invoice, today))
    .toSorted((left, right) => Temporal.PlainDate.compare(left.dueDate, right.dueDate))
  let [oldest] = late
  if (oldest === undefined) return null

  return {
    amount: late.reduce((sum, invoice) => sum + amountOutstanding(invoice), 0),
    days: daysBetween(oldest.dueDate, today),
    invoiceCount: late.length,
    /* Not one paid in part: the reminder asks for the whole amount of the invoice. */
    toRemind: late.find((invoice) => invoiceState(invoice, today) === 'overdue') ?? null,
  }
}
