import { createHash } from 'node:crypto'
import type { Database } from 'remix/data-table'

import type { IssuingParty, Settings } from '../domain/invoice.ts'
import { DEFAULT_ISSUER_LABEL, toIssuingParty } from '../domain/invoice.ts'
import { type Actor, authorOf } from '../domain/person.ts'
import type { Issuing } from './invoice-transitions.ts'
import { findPerson, signatureColumns, signatureFrom } from './people.server.ts'
import { invoices, type IssuingPartiesRow, issuingParties } from './schema.generated.ts'
import { supplierColumns, supplierFrom } from './supplier-columns.ts'

/*
 * The association as documents print it. Every different version is one row under the hash of its
 * content, which an invoice points at, so changing the settings reaches the drafts and no document
 * issued before.
 */

/**
 * The address of a party in `issuing_parties`.
 *
 * Changing what is hashed, or in what order, leaves every stored invoice pointing at a row that is
 * not there. An ordered list and not the object, whose JSON depends on the order its keys were
 * written in.
 */
export function hashIssuer(issuer: IssuingParty): string {
  let { supplier } = issuer
  let parts = [
    issuer.footer,
    issuer.qrOnInvoice,
    issuer.vatNote,
    issuer.signature?.key ?? null,
    issuer.signature?.fileName ?? null,
    supplier.accountNumber,
    supplier.city,
    supplier.email,
    supplier.iban,
    supplier.ico,
    supplier.name,
    supplier.registration,
    supplier.street,
    supplier.web,
    supplier.zip,
  ]

  return createHash('sha256').update(JSON.stringify(parts)).digest('hex')
}

export function issuerFrom(row: IssuingPartiesRow): IssuingParty {
  return {
    footer: row.footer,
    qrOnInvoice: row.has_payment_qr,
    signature: signatureFrom(row),
    supplier: supplierFrom(row),
    vatNote: row.vat_note,
  }
}

/** Keeps the party unless this very one is kept already, and returns its address. */
export async function storeIssuer(transaction: Database, issuer: IssuingParty): Promise<string> {
  let hash = hashIssuer(issuer)

  await transaction.query(issuingParties).upsert(
    {
      footer: issuer.footer,
      has_payment_qr: issuer.qrOnInvoice,
      hash,
      vat_note: issuer.vatNote,
      ...signatureColumns(issuer.signature),
      ...supplierColumns(issuer.supplier),
    },
    { update: {} },
  )

  return hash
}

/**
 * What a document this person issues is stamped with: the name, the word that agrees with it and
 * the picture beside them, the last two read here so that no caller can hand over somebody else's.
 * A document is never held up over a missing signature.
 */
export async function issuingBy(database: Database, by: Actor): Promise<Issuing> {
  let person = await findPerson(database, by.id)

  return {
    actor: authorOf(by),
    label: person?.issuerLabel ?? DEFAULT_ISSUER_LABEL,
    name: by.displayName,
    signature: person?.signature ?? null,
  }
}

/** The party of a draft: the association's data and no signature, since nobody has issued it. */
export function draftIssuer(settings: Settings): IssuingParty {
  return toIssuingParty(settings, null)
}

/**
 * Has every open draft print these settings. One party for them all, since a draft has no
 * signature of its own. An issued document is beyond reach, one returned for correction included.
 */
export async function stampOpenDrafts(transaction: Database, settings: Settings): Promise<void> {
  let hash = await storeIssuer(transaction, draftIssuer(settings))
  await transaction.updateMany(invoices, { issuer_hash: hash }, { where: { status: 'draft' } })
}
