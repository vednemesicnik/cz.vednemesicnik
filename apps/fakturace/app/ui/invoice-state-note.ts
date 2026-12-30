import { daysBetween, formatDate } from '../domain/dates.ts'
import {
  type Invoice,
  type InvoiceState,
  overpaidAmount,
  sendChannelLabel,
  settledOn,
  settledTotal,
} from '../domain/invoice.ts'
import { formatAmount, formatAmountWithCurrency, formatDifference } from '../domain/public/money.ts'
import { days, reminders } from './public/plurals.ts'

/**
 * The quiet line under the tag: what more there is to say about the same fact, or
 * null when the tag has already said all of it.
 */
export function invoiceStateNote(
  invoice: Invoice,
  state: InvoiceState,
  today: Temporal.PlainDate,
  hasDescription: boolean,
): string | null {
  if (state === 'correction') {
    /* The one thing the tag has left to say once the money is back, and it is a statement about
       the state rather than a description — so it outranks the link to the invoice and stands
       wherever the tag does (`7n`). No own row was drawn for it: the doklad prints it in the
       totals and in the history too, and this is the slot the tag already has. */
    if (invoice.refund !== null) return `Vráceno ${formatDate(invoice.refund.on)}`
    /* Which invoice this one puts right is a **description of the document**, not a second
       half of the tag's claim — so where the surface already describes the document, it goes
       there instead (`7m`). In the list there is no such line and the tag carries it, which is
       what `7j` draws in the *Stav* column. */
    if (hasDescription) return null
    return invoice.corrects === null ? null : `k faktuře ${invoice.corrects.number}`
  }

  if (state === 'correcting') {
    let returned = invoice.returnedForCorrection
    return returned === null ? null : `vrátil odběratel ${formatDate(returned.on)}`
  }

  if (state === 'uncollectible') {
    return invoice.writeOff === null ? null : `odepsáno ${invoice.writeOff.on.year}`
  }

  /* `3b` prints the reason as the tag's second line: "Nedoručeno · adresa neexistuje". */
  if (state === 'undelivered') {
    return invoice.undelivered === null ? null : invoice.undelivered.reason
  }

  if (state === 'draft') return 'bez čísla'

  if (state === 'issued') return `vystaveno ${formatDate(invoice.issueDate)}`

  if (state === 'sent') {
    // How it went out is worth more than a countdown when it did not go by e-mail —
    // months later it is the only thing that explains the missing address.
    if (invoice.sentVia !== null && invoice.sentVia !== 'email') {
      let on = formatDate(invoice.sentOn ?? invoice.issueDate)
      /* `5d`: *předáno osobně 28. 7.* — the handover's own words, for every in-person record,
         whichever button wrote it. */
      if (invoice.sentVia === 'in-person') return `předáno osobně ${on}`
      return `${sendChannelLabel(invoice.sentVia)}, ${on}`
    }

    let remaining = daysBetween(today, invoice.dueDate)
    return remaining === 0 ? 'splatná dnes' : `zbývá ${days(remaining)}`
  }

  if (state === 'overdue') {
    let late = days(daysBetween(invoice.dueDate, today))
    return invoice.reminders === 0 ? late : `${late} · ${reminders(invoice.reminders)}`
  }

  if (state === 'paid') {
    let on = settledOn(invoice.total, invoice.payments)
    return on === null ? null : formatDate(on)
  }

  // The design's "4 000 z 8 400 Kč" and "+600 Kč": the tag says what is wrong, the
  // line under it says by how much.
  if (state === 'partial') {
    return `${formatAmount(settledTotal(invoice.payments))} z ${formatAmountWithCurrency(invoice.total)}`
  }

  if (state === 'overpaid') {
    return formatDifference(
      overpaidAmount(invoice.total, invoice.payments),
      formatAmountWithCurrency,
    )
  }

  return invoice.cancelledOn === null ? null : `stornováno ${formatDate(invoice.cancelledOn)}`
}
