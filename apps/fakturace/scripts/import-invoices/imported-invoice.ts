import { TIME_ZONE } from '@vednemesicnik/server-kit/prague-time.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import type { Customer, CustomerId } from '../../app/domain/customer.ts'
import type { Invoice, InvoiceEvent, IssuingParty } from '../../app/domain/invoice.ts'
import { DEFAULT_ISSUER_LABEL } from '../../app/domain/invoice.ts'
import { namedAuthor } from '../../app/domain/person.ts'
import { INVOICE_SPREADSHEET } from '../../app/domain/spreadsheet-source.ts'
import type { SheetCustomer } from './customer-records.ts'
import type { FiledDocument } from './filed-documents.ts'
import type { SheetInvoice } from './invoice-records.ts'

/** A customer of the spreadsheet. What it does not keep starts as on a new customer. */
export function buildCustomer({ email, party }: SheetCustomer): Customer {
  return {
    ...party,
    archived: false,
    ccEmail: '',
    contactName: '',
    created: null,
    delivery: 'email',
    dueDays: null,
    email,
    founder: '',
    id: newRowId(),
    note: '',
    payment: 'bank',
    phone: '',
    rounding: 'none',
    updated: null,
  }
}

export type ImportCircumstances = {
  /** When the import runs. */
  at: Temporal.Instant
  customerId: CustomerId | null
  document: FiledDocument | undefined
  /** The name of whoever issued it. */
  issuedBy: string
  issuer: IssuingParty
}

/**
 * An invoice of the spreadsheet as the app keeps it.
 *
 * It counts as sent, with neither a day nor a way, because the spreadsheet does not say when or how
 * it went: as merely issued it would wait to be sent once more and could be rewritten. Its payment
 * is a transfer, which is what every document of the spreadsheet asked for.
 */
export function buildInvoice(record: SheetInvoice, circumstances: ImportCircumstances): Invoice {
  let { at, customerId, document, issuedBy, issuer } = circumstances
  let { issueDate, outcome, total } = record

  let invoice: Invoice = {
    actKey: null,
    cancelledOn: outcome.kind === 'cancelled' ? outcome.on : null,
    corrects: null,
    customer: record.customer,
    customerId,
    delivery: 'email',
    deliveryEmail: record.deliveryEmail,
    dueDate: record.dueDate,
    history: historyOf(record, at),
    id: newRowId(),
    internalNote: '',
    issueDate,
    issuedBy,
    issuer,
    issuerLabel: DEFAULT_ISSUER_LABEL,
    items: record.items,
    note: record.note,
    number: record.number,
    orderNumber: '',
    payment: 'bank',
    payments:
      outcome.kind === 'paid'
        ? [
            {
              actKey: null,
              amount: total,
              confirmed: true,
              id: newRowId(),
              method: 'bank',
              on: outcome.on,
            },
          ]
        : [],
    printedOn: null,
    recurrenceId: null,
    refund: null,
    reminders: 0,
    returnedForCorrection: null,
    rounding: 'none',
    sentOn: null,
    sentVia: null,
    series: 'invoice',
    status: outcome.kind === 'cancelled' ? 'cancelled' : 'sent',
    total,
    undelivered: null,
    versions: [],
    writeOff: null,
  }
  if (document === undefined) return invoice

  let version = {
    ...document,
    /* The day the document is of. The spreadsheet does not say when its PDF was last made. */
    createdAt: issueDate.toZonedDateTime(TIME_ZONE).toInstant(),
    createdBy: namedAuthor(issuedBy),
    id: newRowId(),
    invoiceId: invoice.id,
    snapshot: invoice,
    versionNumber: 1,
  }
  return { ...invoice, versions: [version] }
}

/** What the spreadsheet knows happened, each on its day. */
function historyOf({ issueDate, outcome, total }: SheetInvoice, at: Temporal.Instant) {
  let event = (
    kind: InvoiceEvent['kind'],
    occurredOn: Temporal.PlainDate,
    amount: number | null = null,
  ): InvoiceEvent => ({
    amount,
    at,
    by: INVOICE_SPREADSHEET,
    channel: null,
    detail: '',
    kind,
    occurredOn,
    signer: null,
    versionNumber: null,
  })

  let history = [event('issued', issueDate)]
  if (outcome.kind === 'paid') history.push(event('paid', outcome.on, total))
  if (outcome.kind === 'cancelled') history.push(event('cancelled', outcome.on))
  return history
}
