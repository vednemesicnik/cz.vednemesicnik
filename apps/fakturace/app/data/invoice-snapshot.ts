import type { DocumentVersion } from '../domain/document-version.ts'
import type { Invoice, InvoiceEvent, Payment } from '../domain/invoice.ts'
import { storedTime, timeFrom } from './stored-time.ts'

/*
 * An invoice as the JSON a filed document keeps of it (`document_versions.snapshot`), and back.
 *
 * JSON turns every Temporal value into a string and has no way to know it should turn one back, so
 * each of them is named here. Guessing by the look of a string would one day take a customer's name
 * for a date. Days stay days and times are UTC instants, as in the columns.
 */

type Json = Record<string, unknown>

/** The text of a snapshot. */
export function snapshotText(invoice: Invoice): string {
  return JSON.stringify(plainInvoice(invoice))
}

/** The invoice a snapshot's text describes, dates and all. */
export function invoiceFromSnapshot(text: string): Invoice {
  return revivedInvoice(JSON.parse(text) as Json)
}

/* A Temporal day writes itself as `2026-07-30`; only the times need their stored form. */
function plainInvoice(invoice: Invoice): Json {
  return {
    ...invoice,
    history: invoice.history.map((event) => ({ ...event, at: storedTime(event.at) })),
    undelivered:
      invoice.undelivered === null
        ? null
        : { ...invoice.undelivered, at: storedTime(invoice.undelivered.at) },
    versions: invoice.versions.map((version) => ({
      ...version,
      createdAt: storedTime(version.createdAt),
      snapshot: plainInvoice(version.snapshot),
    })),
  }
}

function day(value: unknown): Temporal.PlainDate {
  return Temporal.PlainDate.from(value as string)
}

function optionalDay(value: unknown): Temporal.PlainDate | null {
  return value === null ? null : day(value)
}

/** An act with the day it was done on, such as a write-off. */
function revivedAct(value: unknown): Json | null {
  if (value === null) return null
  let act = value as Json
  return { ...act, on: day(act['on']) }
}

function revivedInvoice(plain: Json): Invoice {
  let undelivered = plain['undelivered'] as Json | null

  return {
    ...plain,
    cancelledOn: optionalDay(plain['cancelledOn']),
    dueDate: day(plain['dueDate']),
    history: (plain['history'] as Json[]).map(
      (event) =>
        ({
          ...event,
          at: timeFrom(event['at'] as string),
          occurredOn: optionalDay(event['occurredOn']),
        }) as InvoiceEvent,
    ),
    issueDate: day(plain['issueDate']),
    payments: (plain['payments'] as Json[]).map(
      (payment) => ({ ...payment, on: day(payment['on']) }) as Payment,
    ),
    printedOn: optionalDay(plain['printedOn']),
    refund: revivedAct(plain['refund']),
    returnedForCorrection: revivedAct(plain['returnedForCorrection']),
    sentOn: optionalDay(plain['sentOn']),
    undelivered:
      undelivered === null ? null : { ...undelivered, at: timeFrom(undelivered['at'] as string) },
    versions: (plain['versions'] as Json[]).map(
      (version) =>
        ({
          ...version,
          createdAt: timeFrom(version['createdAt'] as string),
          snapshot: revivedInvoice(version['snapshot'] as Json),
        }) as DocumentVersion,
    ),
    writeOff: revivedAct(plain['writeOff']),
  } as Invoice
}
