import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { stamp } from '@vednemesicnik/server-kit/stamp.ts'
import type { Database } from 'remix/data-table'

import type { Invoice, InvoiceId } from '../domain/invoice.ts'
import { requireInvoice } from './invoice-rows.server.ts'
import { snapshotText } from './invoice-snapshot.ts'
import { storeIssuer } from './issuing-parties.server.ts'
import {
  documentVersions,
  invoiceEvents,
  invoiceItems,
  type InvoicesRow,
  invoices,
  payments,
} from './schema.generated.ts'
import { storedDay } from './stored-day.ts'
import { writeInTurn } from './turn.server.ts'

/** The columns of an invoice, but for the year, which the database derives from the date. */
function invoiceColumns(invoice: Invoice, issuerHash: string): Omit<InvoicesRow, 'issue_year'> {
  return {
    act_key: invoice.actKey,
    cancelled_on: storedDay(invoice.cancelledOn),
    corrects_id: invoice.corrects?.id ?? null,
    corrects_number: invoice.corrects?.number ?? null,
    customer_city: invoice.customer.city,
    customer_id: invoice.customerId,
    customer_identification_number: invoice.customer.identificationNumber,
    customer_name: invoice.customer.name,
    customer_street: invoice.customer.street,
    customer_tax_number: invoice.customer.taxNumber,
    customer_zip: invoice.customer.zip,
    delivery: invoice.delivery,
    delivery_email: invoice.deliveryEmail,
    due_date: invoice.dueDate.toString(),
    id: invoice.id,
    internal_note: invoice.internalNote,
    issue_date: invoice.issueDate.toString(),
    issued_by: invoice.issuedBy,
    issuer_hash: issuerHash,
    issuer_label: invoice.issuerLabel,
    note: invoice.note,
    number: invoice.number,
    order_number: invoice.orderNumber,
    payment: invoice.payment,
    printed_on: storedDay(invoice.printedOn),
    recurrence_id: invoice.recurrenceId,
    refund_act_key: invoice.refund?.actKey ?? null,
    refunded_on: storedDay(invoice.refund?.on ?? null),
    reminders: invoice.reminders,
    returned_key: invoice.returnedForCorrection?.actKey ?? null,
    returned_on: storedDay(invoice.returnedForCorrection?.on ?? null),
    returned_reason: invoice.returnedForCorrection?.reason ?? null,
    rounding: invoice.rounding,
    sent_on: storedDay(invoice.sentOn),
    sent_via: invoice.sentVia,
    series: invoice.series,
    status: invoice.status,
    total: invoice.total,
    undelivered_at: invoice.undelivered === null ? null : stamp(invoice.undelivered.at),
    undelivered_reason: invoice.undelivered?.reason ?? null,
    write_off_key: invoice.writeOff?.actKey ?? null,
    write_off_on: storedDay(invoice.writeOff?.on ?? null),
    write_off_reason: invoice.writeOff?.reason ?? null,
  }
}

/* The lines and the payments are sets the domain rewrites: an edit renumbers the lines, and taking
   a payment back drops it. So both are written anew. */
async function rewriteItems(transaction: Database, invoice: Invoice): Promise<void> {
  await transaction.deleteMany(invoiceItems, { where: { invoice_id: invoice.id } })
  for (let item of invoice.items) {
    await transaction.create(invoiceItems, {
      description: item.description,
      invoice_id: invoice.id,
      position: item.position,
      quantity: item.quantity,
      total: item.total,
      unit: item.unit,
      unit_price: item.unitPrice,
    })
  }
}

async function rewritePayments(transaction: Database, invoice: Invoice): Promise<void> {
  await transaction.deleteMany(payments, { where: { invoice_id: invoice.id } })
  for (let [position, payment] of invoice.payments.entries()) {
    await transaction.create(payments, {
      act_key: payment.actKey,
      amount: payment.amount,
      id: payment.id,
      invoice_id: invoice.id,
      is_confirmed: payment.confirmed,
      method: payment.method,
      paid_on: payment.on.toString(),
      position,
    })
  }
}

/* Versions and history are only ever added to: a version's file is in somebody's hands already, and
   the history says on the screen that nothing in it is rewritten. */
async function addVersions(transaction: Database, invoice: Invoice): Promise<void> {
  let stored = await transaction.count(documentVersions, { where: { invoice_id: invoice.id } })
  for (let version of invoice.versions.slice(stored)) {
    await transaction.create(documentVersions, {
      created_at: stamp(version.createdAt),
      created_by: version.createdBy.name,
      created_by_person_id: version.createdBy.personId,
      file_id: version.fileId,
      file_name: version.fileName,
      file_url: version.fileUrl,
      id: version.id,
      invoice_id: invoice.id,
      sha256: version.sha256,
      size_bytes: version.sizeBytes,
      snapshot: snapshotText(version.snapshot),
      version: version.versionNumber,
    })
  }
}

async function addHistory(transaction: Database, invoice: Invoice): Promise<void> {
  let stored = await transaction.count(invoiceEvents, { where: { invoice_id: invoice.id } })
  for (let event of invoice.history.slice(stored)) {
    await transaction.create(invoiceEvents, {
      amount: event.amount,
      at: stamp(event.at),
      by: event.by.name,
      channel: event.channel,
      detail: event.detail,
      id: newRowId(),
      invoice_id: invoice.id,
      kind: event.kind,
      occurred_on: storedDay(event.occurredOn),
      person_id: event.by.personId,
      signer_name: event.signer?.name ?? null,
      signer_standing: event.signer?.standing ?? null,
      version: event.versionNumber,
    })
  }
}

/**
 * Stores an invoice with everything that belongs to it, in the transaction it is given: a new one
 * whole, a known one as it is now. The rule that wrote an invoice is said once, at its creation.
 */
export async function writeInvoice(transaction: Database, invoice: Invoice): Promise<void> {
  let columns = invoiceColumns(invoice, await storeIssuer(transaction, invoice.issuer))
  let { id: _id, recurrence_id: _recurrenceId, ...changes } = columns

  await transaction.query(invoices).upsert(columns, { update: changes })
  await rewriteItems(transaction, invoice)
  await rewritePayments(transaction, invoice)
  await addVersions(transaction, invoice)
  await addHistory(transaction, invoice)
}

/** One act on an invoice: reads it, applies the rule and stores what comes back. */
export function changeInvoice(
  database: Database,
  id: InvoiceId,
  change: (invoice: Invoice) => Invoice,
): Promise<Invoice> {
  return writeInTurn(database, async (transaction) => {
    let changed = change(await requireInvoice(transaction, id))
    await writeInvoice(transaction, changed)
    return changed
  })
}
