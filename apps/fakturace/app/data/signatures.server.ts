import { createHash } from 'node:crypto'
import { stamp } from '@vednemesicnik/server-kit/stamp.ts'
import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { signatures } from './schema.generated.ts'
import { readInTurn, writeInTurn } from './turn.server.ts'

/**
 * The images of signatures, each under the sha256 of its bytes (`docs/signature.md`).
 *
 * A key can never come to mean other bytes, so the image may be cached for good, and the same image
 * uploaded twice is one row. A row goes only when nothing refers to it: an issued invoice prints
 * the image it was issued with.
 */
export type SignatureStore = {
  /** The image's bytes, or `null` when the key names none. */
  read(key: string): Promise<Uint8Array | null>
  /** Keeps an image and returns its key. The same bytes again only renew when they came. */
  store(bytes: Uint8Array): Promise<string>
  /**
   * Deletes the images that neither a person nor an issued document signs with. One stored since
   * `storedBefore` stays, as whoever uploaded it may not refer to it yet.
   */
  sweepSignatures(storedBefore: Temporal.Instant): Promise<void>
}

/** The key an image is always kept under. */
export function signatureKey(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex')
}

export function createSignatureStore(database: Database): SignatureStore {
  return {
    read(key) {
      return readInTurn(database, async () => {
        let row = await database.find(signatures, { key })
        return row === null ? null : row.bytes
      })
    },

    store(bytes) {
      return writeInTurn(database, async (transaction) => {
        let key = signatureKey(bytes)
        let storedAt = stamp(Temporal.Now.instant())
        await transaction
          .query(signatures)
          .upsert({ bytes, key, stored_at: storedAt }, { update: { stored_at: storedAt } })
        return key
      })
    },

    async sweepSignatures(storedBefore) {
      await writeInTurn(database, (transaction) =>
        transaction.exec(
          sql`DELETE FROM signatures
              WHERE stored_at < ${stamp(storedBefore)}
                AND NOT EXISTS (SELECT 1 FROM people WHERE signature_key = signatures.key)
                AND NOT EXISTS (SELECT 1 FROM issuing_parties WHERE signature_key = signatures.key)`,
        ),
      )
    },
  }
}

/**
 * The image as a `data:` URI, for the PDF converter, which fetches nothing. `null` when the key
 * names no image, and the document then prints the name without one.
 */
export async function signatureDataUrl(key: string, store: SignatureStore): Promise<string | null> {
  let bytes = await store.read(key)
  return bytes === null ? null : `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`
}
