import { stamp } from '@vednemesicnik/server-kit/stamp.ts'

import type { Invoice, InvoiceEvent, Payment } from '../domain/invoice.ts'
import { type Author, namedAuthor } from '../domain/person.ts'

/*
 * An invoice as the JSON a filed document keeps of it (`document_versions.snapshot`), and back.
 *
 * JSON turns every Temporal value into a string and has no way to know it should turn one back, so
 * each of them is named here. Guessing by the look of a string would one day take a customer's name
 * for a date. Days stay days and times are UTC instants, as in the columns.
 *
 * The versions of the document are left out, as `applyDocumentVersion` explains.
 */

type Json = Record<string, unknown>

/** The text of a snapshot. */
export function snapshotText(invoice: Invoice): string {
  /* A Temporal day writes itself as `2026-07-30`; only the times need their stored form. */
  return JSON.stringify({
    ...invoice,
    history: invoice.history.map((event) => ({ ...event, at: stamp(event.at) })),
    undelivered:
      invoice.undelivered === null
        ? null
        : { ...invoice.undelivered, at: stamp(invoice.undelivered.at) },
    versions: [],
  })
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

/** A snapshot filed before events told a person from a name holds the name as a text. */
function author(value: unknown): Author {
  return typeof value === 'string' ? namedAuthor(value) : (value as Author)
}

/** The invoice a snapshot's text describes, dates and all. */
export function invoiceFromSnapshot(text: string): Invoice {
  let plain = JSON.parse(text) as Json
  let undelivered = plain['undelivered'] as Json | null

  return {
    ...plain,
    cancelledOn: optionalDay(plain['cancelledOn']),
    dueDate: day(plain['dueDate']),
    history: (plain['history'] as Json[]).map(
      (event) =>
        ({
          ...event,
          at: Temporal.Instant.from(event['at'] as string),
          by: author(event['by']),
          occurredOn: optionalDay(event['occurredOn']),
          /* A snapshot filed before drafts told of their signer has none. */
          signer: event['signer'] ?? null,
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
      undelivered === null
        ? null
        : { ...undelivered, at: Temporal.Instant.from(undelivered['at'] as string) },
    writeOff: revivedAct(plain['writeOff']),
  } as Invoice
}
