import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import type { ActKey, Invoice, InvoiceId, PaymentDraft, PaymentId } from '../domain/invoice.ts'
import { compareByNewest } from '../domain/invoice.ts'
import type { Author } from '../domain/person.ts'
import { readInvoices } from './invoice-rows.server.ts'
import {
  applyPayment,
  applyPaymentRemoval,
  applyPaymentReversal,
  applyPaymentUpdate,
  applyRefund,
  applyWriteOff,
  applyWriteOffReversal,
} from './invoice-transitions.ts'
import { changeInvoice } from './invoice-writing.server.ts'
import { readInTurn } from './turn.server.ts'

/** The money of an invoice: what came, what went back and what nobody will ask for any more. */
export type PaymentStore = {
  /**
   * Every invoice with a payment dated between the two days, both included, whatever year it was
   * issued in. Newest first. Which of its payments count is `paidBetween`'s to say.
   */
  listInvoicesPaidBetween(from: Temporal.PlainDate, to: Temporal.PlainDate): Promise<Invoice[]>
  /**
   * Records money that arrived. It appends, since an invoice may be paid in parts, and "paid" is
   * what the sum turns out to be rather than something set.
   *
   * **Idempotent on `payment.actKey`**, and the same holds for `writeOff` and `recordRefund`: a
   * press whose answer was lost can be made again without writing the money twice. See
   * {@link ActKey}.
   */
  recordPayment(id: InvoiceId, payment: PaymentDraft, by: Author): Promise<Invoice>
  /**
   * Records that the money went back, which is the one thing a corrective document waits for.
   *
   * Only a corrective document has one, and only until it is recorded: there is no way back from
   * it, so a second answer is refused rather than written over the first.
   */
  recordRefund(
    id: InvoiceId,
    refund: { actKey: ActKey; on: Temporal.PlainDate },
    by: Author,
  ): Promise<Invoice>
  /**
   * Takes one payment back and leaves the others. Removing one that is already gone returns the
   * invoice unchanged, which is what makes a repeated press safe: its key would have had to live on
   * the payment it removed.
   */
  removePayment(id: InvoiceId, paymentId: PaymentId, by: Author): Promise<Invoice>
  /**
   * Drops every payment of the invoice, the design's "Vrátit mezi nezaplacené". All of them, since
   * it is for a payment that turns out to be somebody else's; one alone is `removePayment`.
   */
  removePayments(id: InvoiceId, by: Author): Promise<Invoice>
  /** Puts a written-off invoice back among the ones being chased. */
  reverseWriteOff(id: InvoiceId, by: Author): Promise<Invoice>
  /**
   * Rewrites one payment's day, amount and method, and leaves every other payment as it was, its id
   * and its place among them included. The state follows from the new sum.
   *
   * Idempotent on `payment.actKey`, which the payment keeps. A press that changes nothing records
   * nothing.
   */
  updatePayment(
    id: InvoiceId,
    paymentId: PaymentId,
    payment: PaymentDraft,
    by: Author,
  ): Promise<Invoice>
  /**
   * Gives up on collecting, without touching the document: `cancelInvoice` voids it, this only
   * stops chasing it. A repeat of one press keeps the first one's date and reason.
   */
  writeOff(
    id: InvoiceId,
    writeOff: { actKey: ActKey; on: Temporal.PlainDate; reason: string },
    by: Author,
  ): Promise<Invoice>
}

export function createPaymentStore(database: Database): PaymentStore {
  return {
    async listInvoicesPaidBetween(from, to) {
      let paid = await readInTurn(database, () =>
        readInvoices(
          database,
          sql`i.id IN (
            SELECT invoice_id FROM payments
            WHERE paid_on BETWEEN ${from.toString()} AND ${to.toString()}
          )`,
        ),
      )
      return paid.sort(compareByNewest)
    },

    recordPayment(id, payment, by) {
      return changeInvoice(database, id, (invoice) =>
        applyPayment(invoice, payment, by, newRowId()),
      )
    },

    recordRefund(id, refund, by) {
      return changeInvoice(database, id, (invoice) => applyRefund(invoice, refund, by))
    },

    removePayment(id, paymentId, by) {
      return changeInvoice(database, id, (invoice) => applyPaymentRemoval(invoice, paymentId, by))
    },

    removePayments(id, by) {
      return changeInvoice(database, id, (invoice) => applyPaymentReversal(invoice, by))
    },

    reverseWriteOff(id, by) {
      return changeInvoice(database, id, (invoice) => applyWriteOffReversal(invoice, by))
    },

    updatePayment(id, paymentId, payment, by) {
      return changeInvoice(database, id, (invoice) =>
        applyPaymentUpdate(invoice, paymentId, payment, by),
      )
    },

    writeOff(id, writeOff, by) {
      return changeInvoice(database, id, (invoice) => applyWriteOff(invoice, writeOff, by))
    },
  }
}
