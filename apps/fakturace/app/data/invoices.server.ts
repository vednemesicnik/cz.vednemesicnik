import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import type { CustomerId } from '../domain/customer.ts'
import { today } from '../domain/dates.ts'
import type { ActKey, Invoice, InvoiceDraft, InvoiceId } from '../domain/invoice.ts'
import { compareByNewest, issuerDiffers } from '../domain/invoice.ts'
import type { Actor } from '../domain/person.ts'
import type { Hellers } from '../domain/public/money.ts'
import { findInvoice, readInvoices, requireInvoice } from './invoice-rows.server.ts'
import {
  applyCancel,
  applyEdit,
  applyInternalNote,
  applyIssue,
  applyReturnForCorrection,
  assertCorrectable,
  assertDeletable,
  assertIssuable,
  buildCorrection,
  buildDraft,
  buildDuplicate,
} from './invoice-transitions.ts'
import { changeInvoice, writeInvoice } from './invoice-writing.server.ts'
import { draftIssuer, issuingBy, storeIssuer } from './issuing-parties.server.ts'
import { allocateNumber } from './number-ledger.server.ts'
import { invoices } from './schema.generated.ts'
import { readSettings } from './settings.server.ts'
import { storedTime } from './stored-time.ts'
import { readInTurn, writeInTurn } from './turn.server.ts'

export type InvoiceStore = {
  /** Marks an invoice cancelled. Its number stays reserved forever. */
  cancelInvoice(id: InvoiceId, by: string): Promise<Invoice>
  /**
   * How many drafts would print something other than the current settings, which Settings says
   * after the association's data change. Drafts only: an issued document is beyond reach by design.
   */
  countStaleDrafts(): Promise<number>
  /** Stores a new draft. No number is allocated and nothing is signed: see `issueInvoice`. */
  createDraft(draft: InvoiceDraft, by: string): Promise<Invoice>
  /** Discards a draft outright. Only ever a draft: an issued invoice is cancelled. */
  deleteDraft(id: InvoiceId): Promise<void>
  /** Copies an invoice into a fresh draft, carrying nothing that was earned. */
  duplicateInvoice(id: InvoiceId, by: string): Promise<Invoice>
  getInvoice(id: InvoiceId): Promise<Invoice | null>
  /**
   * Writes a corrective tax document against an issued invoice and returns the new document.
   *
   * It has no draft: the document it corrects is in somebody's hands, so the correction is issued
   * outright and takes its number from the `ODD` series.
   *
   * **Idempotent on `correction.actKey`**: a repeat of one press is answered with the document that
   * press issued, and no second number is spent. The key sits on the document the act created: see
   * {@link ActKey}.
   */
  issueCorrection(
    id: InvoiceId,
    correction: {
      actKey: ActKey
      change: Hellers
      dueDate: Temporal.PlainDate | null
      issueDate: Temporal.PlainDate
      reason: string
    },
    by: Actor,
  ): Promise<Invoice>
  /**
   * Allocates the number, freezes the amounts, starts the payment term and stamps the signature of
   * the person issuing it. All of it or nothing: an issue that fails spends no number.
   */
  issueInvoice(id: InvoiceId, by: Actor): Promise<Invoice>
  /**
   * The corrective documents issued against these invoices, whatever year they were issued in,
   * cancelled ones included: what an invoice shows about them is the caller's to decide. Across
   * years because a list shows one: an increase issued in January corrects a December invoice.
   */
  listCorrectionsFor(ids: readonly InvoiceId[]): Promise<Invoice[]>
  /** Those an e-mail was sent about since then, whatever year they were issued in. */
  listInvoicesEmailedSince(since: Temporal.PlainDateTime): Promise<Invoice[]>
  /** Newest first. Drafts stand above everything, having no number. */
  listInvoices(year: number): Promise<Invoice[]>
  /** Newest first, all years: the history table of a customer's detail. */
  listInvoicesForCustomer(id: CustomerId): Promise<Invoice[]>
  /** Years that have invoices, plus the current one, descending. */
  listYears(): Promise<number[]>
  /**
   * Copies the current settings onto every draft anew, and answers how many changed.
   *
   * A draft would otherwise print old details on the day it is issued. Never on its own: the app
   * offers it on the settings screen and the person decides. It touches nothing but drafts, ever.
   */
  restampOpenDrafts(): Promise<number>
  /**
   * Records that the customer sent it back, which is what unlocks editing.
   *
   * A sent invoice is otherwise locked, so this is the one door into it, and it takes a reason
   * because the covering sentence and the history entry are built from it. `recordSent` closes the
   * door again. Idempotent on `returned.actKey`.
   */
  returnForCorrection(
    id: InvoiceId,
    returned: { actKey: ActKey; on: Temporal.PlainDate; reason: string },
    by: string,
  ): Promise<Invoice>
  /** The one field editable in every state, including paid: it is never printed. */
  setInternalNote(id: InvoiceId, note: string, by: string): Promise<Invoice>
  updateInvoice(id: InvoiceId, draft: InvoiceDraft, by: string): Promise<Invoice>
}

/** The drafts whose stamped party is not what the settings say now. */
async function readStaleDrafts(database: Database): Promise<Invoice[]> {
  let settings = await readSettings(database)
  let drafts = await readInvoices(database, sql`i.status = 'draft'`)
  return drafts.filter((invoice) => issuerDiffers(invoice.issuer, settings))
}

export function createInvoiceStore(database: Database): InvoiceStore {
  return {
    cancelInvoice(id, by) {
      return changeInvoice(database, id, (invoice) => applyCancel(invoice, by))
    },

    async countStaleDrafts() {
      return (await readInTurn(database, readStaleDrafts)).length
    },

    createDraft(draft, by) {
      return writeInTurn(database, async (transaction) => {
        let invoice = buildDraft(draft, by, newRowId(), await draftIssuer(transaction))
        await writeInvoice(transaction, invoice)
        return invoice
      })
    },

    deleteDraft(id) {
      return writeInTurn(database, async (transaction) => {
        assertDeletable(await requireInvoice(transaction, id))
        await transaction.delete(invoices, id)
      })
    },

    duplicateInvoice(id, by) {
      return writeInTurn(database, async (transaction) => {
        let original = await requireInvoice(transaction, id)
        // Stamped from the settings and not from the original: a copy is new work.
        let copy = buildDuplicate(original, by, newRowId(), await draftIssuer(transaction))
        await writeInvoice(transaction, copy)
        return copy
      })
    },

    getInvoice(id) {
      return readInTurn(database, () => findInvoice(database, id))
    },

    issueCorrection(id, correction, by) {
      return writeInTurn(database, async (transaction) => {
        /* Before the state is asked about: the first press has spent a number already, so the second
           is owed that document rather than a refusal. */
        if (correction.actKey !== null) {
          let [issued] = await readInvoices(transaction, sql`i.act_key = ${correction.actKey}`)
          if (issued !== undefined) return issued
        }

        let invoice = await requireInvoice(transaction, id)
        assertCorrectable(invoice, correction)

        let document = buildCorrection(
          invoice,
          correction,
          await issuingBy(transaction, by),
          newRowId(),
          await allocateNumber(transaction, 'correction', correction.issueDate.year),
        )
        await writeInvoice(transaction, document)
        return document
      })
    },

    issueInvoice(id, by) {
      return writeInTurn(database, async (transaction) => {
        let invoice = await requireInvoice(transaction, id)
        assertIssuable(invoice, await readSettings(transaction))

        let issued = applyIssue(
          invoice,
          await issuingBy(transaction, by),
          await allocateNumber(transaction, 'invoice', invoice.issueDate.year),
        )
        await writeInvoice(transaction, issued)
        return issued
      })
    },

    async listCorrectionsFor(ids) {
      if (ids.length === 0) return []
      let corrections = await readInTurn(database, () =>
        readInvoices(database, sql`i.corrects_id IN ${[...ids]}`),
      )
      return corrections.sort(compareByNewest)
    },

    async listInvoices(year) {
      let ofYear = await readInTurn(database, () =>
        readInvoices(database, sql`i.issue_year = ${year}`),
      )
      return ofYear.sort(compareByNewest)
    },

    listInvoicesEmailedSince(since) {
      return readInTurn(database, () =>
        readInvoices(
          database,
          sql`EXISTS (
            SELECT 1 FROM invoice_events
            WHERE invoice_id = i.id
              AND kind IN ('reminded', 'sent')
              AND channel = 'email'
              AND at >= ${storedTime(since)}
          )`,
        ),
      )
    },

    async listInvoicesForCustomer(id) {
      let ofCustomer = await readInTurn(database, () =>
        readInvoices(database, sql`i.customer_id = ${id}`),
      )
      return ofCustomer.sort(compareByNewest)
    },

    async listYears() {
      let result = await readInTurn(database, () =>
        database.exec(sql`SELECT DISTINCT issue_year FROM invoices`),
      )
      // The current year is offered even before it has an invoice, or nobody could reach it.
      let years = new Set([
        today().year,
        ...(result.rows ?? []).map((row) => Number(row['issue_year'])),
      ])
      return [...years].sort((left, right) => right - left)
    },

    restampOpenDrafts() {
      return writeInTurn(database, async (transaction) => {
        let stale = await readStaleDrafts(transaction)
        // One party for them all, since a draft has no signature of its own.
        let hash = await storeIssuer(transaction, await draftIssuer(transaction))
        for (let invoice of stale) {
          await transaction.update(invoices, invoice.id, { issuer_hash: hash })
        }
        return stale.length
      })
    },

    returnForCorrection(id, returned, by) {
      return changeInvoice(database, id, (invoice) =>
        applyReturnForCorrection(invoice, returned, by),
      )
    },

    setInternalNote(id, note, by) {
      return changeInvoice(database, id, (invoice) => applyInternalNote(invoice, note, by))
    },

    updateInvoice(id, draft, by) {
      return changeInvoice(database, id, (invoice) => applyEdit(invoice, draft, by))
    },
  }
}
