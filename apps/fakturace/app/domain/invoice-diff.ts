import { formatDate } from './dates.ts'
import type {
  BillingParty,
  Invoice,
  InvoiceDraft,
  InvoiceItem,
  InvoicePayment,
  Payment,
  PaymentDraft,
} from './invoice.ts'
import { paymentMethodInSentence, paymentOnDocumentLabel } from './invoice.ts'
import type { Hellers, Rounding } from './public/money.ts'
import {
  formatAmount,
  formatAmountWithCurrency,
  formatQuantity,
  roundingLabel,
} from './public/money.ts'

/**
 * What changed between a stored invoice and the edit about to replace it, as one
 * line of history.
 *
 * The design asks the history to show **old → new** rather than "upravena", because
 * the whole reason an issued invoice may be edited at all is that somebody can see
 * afterwards exactly what moved. It also fixes the granularity: one line per event,
 * so this summarises rather than enumerating — an edit that touched six things says
 * so and names the first few.
 *
 * Only fields that appear on the document are compared. The internal note has its
 * own event, because changing it is not an edit to the invoice.
 */

const MAX_NAMED_CHANGES = 3

/* *neuvedeno* rather than a dash (the copywriter, 17 Sep 2026): a dash would read as the line's own
   separator and say nothing about what the gap means. */
const NOT_GIVEN = 'neuvedeno'
const NO_UNIT = 'bez jednotky'

/*
 * The `undefined` these accept is a snapshot filed before its field existed: `describeChanges`
 * also compares two snapshots for the version row, and an old one would otherwise report
 * *neuvedeno → neuvedeno*, or fail on a label lookup.
 */
function given(value: string | undefined): string {
  return value ?? ''
}

function paymentLabel(payment: InvoicePayment | undefined): string {
  return payment === undefined ? NOT_GIVEN : paymentOnDocumentLabel(payment)
}

function roundingLabelOf(rounding: Rounding | undefined): string {
  return rounding === undefined ? NOT_GIVEN : roundingLabel(rounding)
}

function orNotGiven(value: string): string {
  return value === '' ? NOT_GIVEN : value
}

/** *Příkladná 12, 000 08 Ukázková* — the parts that are there, or *neuvedeno* when none is. */
function describeAddress(party: BillingParty): string {
  let town = [given(party.zip), given(party.city)].filter((part) => part !== '').join(' ')
  return orNotGiven([given(party.street), town].filter((part) => part !== '').join(', '))
}

/** One field as *⟨pole⟩: ⟨stará⟩ → ⟨nová⟩*, or nothing when the two read the same. */
function fieldChange(label: string, before: string, after: string): string[] {
  return before === after ? [] : [`${label}: ${before} → ${after}`]
}

function describeItem(item: InvoiceItem): string {
  return `${formatQuantity(item.quantity)} × ${formatAmount(item.unitPrice)}`
}

function itemChanges(before: readonly InvoiceItem[], after: readonly InvoiceItem[]): string[] {
  let changes: string[] = []

  for (let position = 0; position < Math.max(before.length, after.length); position += 1) {
    let old = before[position]
    let next = after[position]
    let label = `položka ${position + 1}`

    if (old === undefined && next !== undefined) {
      changes.push(`${label} přidána (${formatAmount(next.total)})`)
      continue
    }

    if (old !== undefined && next === undefined) {
      changes.push(`${label} odebrána (${formatAmount(old.total)})`)
      continue
    }

    if (old === undefined || next === undefined) continue

    if (old.description !== next.description) {
      changes.push(`${label}: popis změněn`)
    }

    if (old.quantity !== next.quantity || old.unitPrice !== next.unitPrice) {
      changes.push(`${label}: ${describeItem(old)} → ${describeItem(next)}`)
    }

    changes.push(
      ...fieldChange(
        `${label}, jednotka`,
        given(old.unit) === '' ? NO_UNIT : given(old.unit),
        given(next.unit) === '' ? NO_UNIT : given(next.unit),
      ),
    )
  }

  return changes
}

/**
 * Returns the history detail for an edit, or `null` when nothing on the document
 * actually moved — in which case no event should be written at all. Re-saving a
 * form without touching it is not a change, and a history full of those is a
 * history nobody reads.
 */
export function describeChanges(before: Invoice, after: InvoiceDraft): string | null {
  let changes: string[] = []

  if (before.customer.name !== after.customer.name) {
    changes.push(`odběratel: ${before.customer.name} → ${after.customer.name}`)
  }

  changes.push(
    ...fieldChange(
      'IČO odběratele',
      orNotGiven(given(before.customer.identificationNumber)),
      orNotGiven(given(after.customer.identificationNumber)),
    ),
    ...fieldChange(
      'DIČ odběratele',
      orNotGiven(given(before.customer.taxNumber)),
      orNotGiven(given(after.customer.taxNumber)),
    ),
    ...fieldChange(
      'adresa odběratele',
      describeAddress(before.customer),
      describeAddress(after.customer),
    ),
  )

  if (!before.issueDate.equals(after.issueDate)) {
    changes.push(`vystaveno: ${formatDate(before.issueDate)} → ${formatDate(after.issueDate)}`)
  }

  if (!before.dueDate.equals(after.dueDate)) {
    changes.push(`splatnost: ${formatDate(before.dueDate)} → ${formatDate(after.dueDate)}`)
  }

  changes.push(
    ...fieldChange('způsob úhrady', paymentLabel(before.payment), paymentLabel(after.payment)),
    ...fieldChange(
      'číslo objednávky',
      orNotGiven(given(before.orderNumber)),
      orNotGiven(given(after.orderNumber)),
    ),
  )

  changes.push(...itemChanges(before.items, after.items))

  changes.push(
    ...fieldChange(
      'zaokrouhlení',
      roundingLabelOf(before.rounding),
      roundingLabelOf(after.rounding),
    ),
  )

  if (before.note !== after.note) changes.push('poznámka změněna')

  if (changes.length === 0) return null

  let named = changes.slice(0, MAX_NAMED_CHANGES).join(', ')
  let rest = changes.length - MAX_NAMED_CHANGES

  return rest > 0 ? `${named} a další ${rest}` : named
}

function isSameItem(left: InvoiceItem, right: InvoiceItem | undefined): boolean {
  return (
    right !== undefined &&
    left.description === right.description &&
    left.quantity === right.quantity &&
    left.total === right.total &&
    left.unit === right.unit &&
    left.unitPrice === right.unitPrice
  )
}

/**
 * Whether the invoice prints anything an edit can change differently from the version filed.
 *
 * `5c` (22 Vystavení a editace faktury): *„Uložení, které nezmění nic, a přesto vyrobí verzi, je
 * chyba ve verzování."* The comparison is against the filed snapshot rather than the invoice
 * before the save, so a save that follows a render the converter never finished still files the
 * document the store is missing.
 *
 * Every field an edit writes and the sheet prints — the same fields `describeChanges` names, so
 * a version never stands in the history without the edit that made it. A snapshot older than
 * one of these fields reads as changed, which costs a version rather than losing one.
 */
export function hasEditSinceFiled(invoice: Invoice, filed: Invoice): boolean {
  let customer = invoice.customer
  let filedCustomer = filed.customer

  return !(
    customer.city === filedCustomer.city &&
    customer.identificationNumber === filedCustomer.identificationNumber &&
    customer.name === filedCustomer.name &&
    customer.street === filedCustomer.street &&
    customer.taxNumber === filedCustomer.taxNumber &&
    customer.zip === filedCustomer.zip &&
    invoice.dueDate.equals(filed.dueDate) &&
    invoice.issueDate.equals(filed.issueDate) &&
    invoice.items.length === filed.items.length &&
    invoice.items.every((item, index) => isSameItem(item, filed.items[index])) &&
    invoice.note === filed.note &&
    invoice.orderNumber === filed.orderNumber &&
    invoice.payment === filed.payment &&
    invoice.rounding === filed.rounding &&
    invoice.total === filed.total
  )
}

/** *28. 7. → 18. 7. 2026*, and both years spelled out only when they differ. */
function describeDates(before: Temporal.PlainDate, after: Temporal.PlainDate): string {
  if (before.year !== after.year) return `${formatDate(before)} → ${formatDate(after)}`

  let dayAndMonth = before.toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric' })
  return `${dayAndMonth} → ${formatDate(after)}`
}

/**
 * What an edit of one payment changed, as the history line carries it — or `null` when nothing
 * moved, in which case no event is written.
 *
 * `Vystavení a historie → Historie`: *„Upravena platba [⟨částka⟩] — ⟨pole⟩ ⟨stará⟩ → ⟨nová⟩ · ⟨konatel⟩"*,
 * and the amount stands on the line exactly once. Unchanged, it names the payment and travels as
 * the event's `amount`; changed, the pair names it instead, so `amount` is null and the pair
 * leads the detail. The card's order — date, then method — follows it. That puts a changed amount
 * ahead of the date, which is how the card draws it and how `7h` says it (*„částka … je prvním
 * změněným polem"*), where the note's own list reads *datum, částka, způsob*.
 *
 * The date may stand here though the payment's own line leaves it out: the totals print the
 * current one, and the old one is printed nowhere else.
 */
export function describePaymentChange(
  before: Payment,
  after: PaymentDraft,
): { amount: Hellers | null; detail: string } | null {
  let changes: string[] = []
  let isAmountChanged = before.amount !== after.amount

  if (isAmountChanged) {
    changes.push(
      `částka ${formatAmount(before.amount)} → ${formatAmountWithCurrency(after.amount)}`,
    )
  }
  if (!before.on.equals(after.on)) changes.push(`datum ${describeDates(before.on, after.on)}`)
  if (before.method !== after.method) {
    changes.push(
      `způsob ${paymentMethodInSentence(before.method)} → ${paymentMethodInSentence(after.method)}`,
    )
  }

  if (changes.length === 0) return null

  return { amount: isAmountChanged ? null : before.amount, detail: changes.join(', ') }
}
