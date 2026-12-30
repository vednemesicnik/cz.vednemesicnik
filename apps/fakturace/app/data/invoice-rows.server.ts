import { readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'
import type { Database, SqlStatement } from 'remix/data-table'
import { sql } from 'remix/data-table'

import type { DocumentVersion } from '../domain/document-version.ts'
import type {
  Invoice,
  InvoiceEvent,
  InvoiceId,
  InvoiceItem,
  IssuingParty,
  Payment,
} from '../domain/invoice.ts'
import { authorFrom } from './author-columns.ts'
import { invoiceFromSnapshot } from './invoice-snapshot.ts'
import { repositoryError } from './invoice-repository.ts'
import { issuerFrom } from './issuing-parties.server.ts'
import {
  type DocumentVersionsRow,
  documentVersions,
  type InvoiceEventsRow,
  invoiceEvents,
  type InvoiceItemsRow,
  invoiceItems,
  type InvoicesRow,
  invoices,
  issuingParties,
  type PaymentsRow,
  payments,
} from './schema.generated.ts'
import { dayFrom } from './stored-day.ts'

/* An invoice put together from the tables that hold it. */

function itemFrom(row: InvoiceItemsRow): InvoiceItem {
  return {
    description: row.description,
    position: row.position,
    quantity: row.quantity,
    total: row.total,
    unit: row.unit,
    unitPrice: row.unit_price,
  }
}

function paymentFrom(row: PaymentsRow): Payment {
  return {
    actKey: row.act_key,
    amount: row.amount,
    confirmed: row.is_confirmed,
    id: row.id,
    method: row.method,
    on: Temporal.PlainDate.from(row.paid_on),
  }
}

function eventFrom(row: InvoiceEventsRow): InvoiceEvent {
  return {
    amount: row.amount,
    at: Temporal.Instant.from(row.at),
    by: authorFrom(row.by, row.person_id),
    channel: row.channel,
    detail: row.detail,
    kind: row.kind,
    occurredOn: dayFrom(row.occurred_on),
    signer:
      row.signer_name === null || row.signer_standing === null
        ? null
        : { name: row.signer_name, standing: row.signer_standing },
    versionNumber: row.version,
  }
}

function versionFrom(row: DocumentVersionsRow): DocumentVersion {
  return {
    createdAt: Temporal.Instant.from(row.created_at),
    createdBy: authorFrom(row.created_by, row.created_by_person_id),
    fileId: row.file_id,
    fileName: row.file_name,
    fileUrl: row.file_url,
    id: row.id,
    invoiceId: row.invoice_id,
    sha256: row.sha256,
    sizeBytes: row.size_bytes,
    snapshot: invoiceFromSnapshot(row.snapshot),
    versionNumber: row.version,
  }
}

/** What an invoice has in the other tables. */
type InvoiceParts = {
  history: InvoiceEvent[]
  issuer: IssuingParty
  items: InvoiceItem[]
  payments: Payment[]
  versions: DocumentVersion[]
}

function invoiceFrom(row: InvoicesRow, parts: InvoiceParts): Invoice {
  return {
    actKey: row.act_key,
    cancelledOn: dayFrom(row.cancelled_on),
    corrects:
      row.corrects_id === null || row.corrects_number === null
        ? null
        : { id: row.corrects_id, number: row.corrects_number },
    customer: {
      city: row.customer_city,
      identificationNumber: row.customer_identification_number,
      name: row.customer_name,
      street: row.customer_street,
      taxNumber: row.customer_tax_number,
      zip: row.customer_zip,
    },
    customerId: row.customer_id,
    delivery: row.delivery,
    deliveryEmail: row.delivery_email,
    dueDate: Temporal.PlainDate.from(row.due_date),
    id: row.id,
    internalNote: row.internal_note,
    issueDate: Temporal.PlainDate.from(row.issue_date),
    issuedBy: row.issued_by,
    issuerLabel: row.issuer_label,
    note: row.note,
    number: row.number,
    orderNumber: row.order_number,
    payment: row.payment,
    printedOn: dayFrom(row.printed_on),
    recurrenceId: row.recurrence_id,
    refund:
      row.refunded_on === null
        ? null
        : { actKey: row.refund_act_key, on: Temporal.PlainDate.from(row.refunded_on) },
    reminders: row.reminders,
    returnedForCorrection:
      row.returned_on === null || row.returned_reason === null
        ? null
        : {
            actKey: row.returned_key,
            on: Temporal.PlainDate.from(row.returned_on),
            reason: row.returned_reason,
          },
    rounding: row.rounding,
    sentOn: dayFrom(row.sent_on),
    sentVia: row.sent_via,
    series: row.series,
    status: row.status,
    total: row.total,
    undelivered:
      row.undelivered_at === null || row.undelivered_reason === null
        ? null
        : { at: Temporal.Instant.from(row.undelivered_at), reason: row.undelivered_reason },
    writeOff:
      row.write_off_on === null || row.write_off_reason === null
        ? null
        : {
            actKey: row.write_off_key,
            on: Temporal.PlainDate.from(row.write_off_on),
            reason: row.write_off_reason,
          },
    ...parts,
  }
}

/** The rows of a table under the invoice each belongs to, in the order they came in. */
function byInvoice<Row extends { invoice_id: string }, Value>(
  rows: Row[],
  valueFrom: (row: Row) => Value,
): (id: InvoiceId) => Value[] {
  let values = new Map<InvoiceId, Value[]>()
  for (let row of rows) {
    let known = values.get(row.invoice_id)
    if (known === undefined) values.set(row.invoice_id, [valueFrom(row)])
    else known.push(valueFrom(row))
  }
  return (id) => values.get(id) ?? []
}

/**
 * Whole invoices, the one written last first.
 *
 * One query for each table and never one for each invoice, so a year takes the same six queries
 * however many invoices it has.
 *
 * @param condition Of the `invoices` table under the name `i`.
 */
export async function readInvoices(
  database: Database,
  condition: SqlStatement,
): Promise<Invoice[]> {
  let rows = readTableRows(
    invoices,
    await database.exec(sql`SELECT i.* FROM invoices i WHERE ${condition} ORDER BY i.rowid DESC`),
  )
  if (rows.length === 0) return []

  let ids = sql`SELECT i.id FROM invoices i WHERE ${condition}`
  let itemsOf = byInvoice(
    readTableRows(
      invoiceItems,
      await database.exec(
        sql`SELECT * FROM invoice_items WHERE invoice_id IN (${ids}) ORDER BY position`,
      ),
    ),
    itemFrom,
  )
  let paymentsOf = byInvoice(
    readTableRows(
      payments,
      await database.exec(
        sql`SELECT * FROM payments WHERE invoice_id IN (${ids}) ORDER BY position`,
      ),
    ),
    paymentFrom,
  )
  let historyOf = byInvoice(
    readTableRows(
      invoiceEvents,
      await database.exec(
        sql`SELECT * FROM invoice_events WHERE invoice_id IN (${ids}) ORDER BY rowid`,
      ),
    ),
    eventFrom,
  )
  let versionsOf = byInvoice(
    readTableRows(
      documentVersions,
      await database.exec(
        sql`SELECT * FROM document_versions WHERE invoice_id IN (${ids}) ORDER BY version`,
      ),
    ),
    versionFrom,
  )
  let issuers = new Map(
    readTableRows(
      issuingParties,
      await database.exec(
        sql`SELECT * FROM issuing_parties
            WHERE hash IN (SELECT i.issuer_hash FROM invoices i WHERE ${condition})`,
      ),
    ).map((row) => [row.hash, row]),
  )

  return rows.map((row) =>
    invoiceFrom(row, {
      history: historyOf(row.id),
      issuer: issuerFrom(issuers.get(row.issuer_hash)!),
      items: itemsOf(row.id),
      payments: paymentsOf(row.id),
      versions: versionsOf(row.id),
    }),
  )
}

export async function findInvoice(database: Database, id: InvoiceId): Promise<Invoice | null> {
  return (await readInvoices(database, sql`i.id = ${id}`))[0] ?? null
}

/** The invoice, or a refusal the user can read. */
export async function requireInvoice(database: Database, id: InvoiceId): Promise<Invoice> {
  let invoice = await findInvoice(database, id)
  if (invoice === null) throw repositoryError('Faktura neexistuje.')
  return invoice
}
