import type { Database } from 'remix/data-table'

import type { Invoice, InvoiceId, SendChannel } from '../domain/invoice.ts'
import type { Author } from '../domain/person.ts'
import {
  applyDeliveryAddress,
  applyPrinted,
  applyReminder,
  applySend,
  applyUndelivered,
} from './invoice-transitions.ts'
import { changeInvoice } from './invoice-writing.server.ts'

/** How an issued invoice reached the customer, and what came after it. */
export type DeliveryStore = {
  /**
   * Points a sent invoice at a different address, without touching the document: the narrow
   * exception to the edit lock, for the window that repairs a bounced address and sends again.
   */
  changeDeliveryAddress(id: InvoiceId, address: string, by: Author): Promise<Invoice>
  /** Records that the invoice was printed. Only while it is `issued`, and the first date stays. */
  recordPrinted(id: InvoiceId, on: Temporal.PlainDate): Promise<Invoice>
  /** Counts one more reminder against an overdue invoice. */
  recordReminder(
    id: InvoiceId,
    reminded: { isByHand: boolean; on: Temporal.PlainDate; to: string; via: SendChannel },
    by: Author,
  ): Promise<Invoice>
  /** Records that the invoice reached the customer, however it got there. */
  recordSent(
    id: InvoiceId,
    sent: {
      /** Whether a person records it, rather than the app having sent it: see `applySend`. */
      isByHand: boolean
      on: Temporal.PlainDate
      to: string
      via: SendChannel
      /** The document version the customer was given: see `applySend`. */
      versionNumber: number | null
    },
    by: Author,
  ): Promise<Invoice>
  /**
   * Records that the e-mail carrying an invoice came back.
   *
   * It has no `by`: the sweep of the mailbox finds it and nobody did it. A repeat is absorbed,
   * since the same mailbox read again returns the same failure.
   */
  recordUndelivered(
    id: InvoiceId,
    bounce: { at: Temporal.PlainDateTime; reason: string },
  ): Promise<Invoice>
}

export function createDeliveryStore(database: Database): DeliveryStore {
  return {
    changeDeliveryAddress(id, address, by) {
      return changeInvoice(database, id, (invoice) => applyDeliveryAddress(invoice, address, by))
    },

    recordPrinted(id, on) {
      return changeInvoice(database, id, (invoice) => applyPrinted(invoice, on))
    },

    recordReminder(id, reminded, by) {
      return changeInvoice(database, id, (invoice) => applyReminder(invoice, reminded, by))
    },

    recordSent(id, sent, by) {
      return changeInvoice(database, id, (invoice) => applySend(invoice, sent, by))
    },

    recordUndelivered(id, bounce) {
      return changeInvoice(database, id, (invoice) => applyUndelivered(invoice, bounce))
    },
  }
}
