import { createHash } from 'node:crypto'
import { stamp } from '@vednemesicnik/server-kit/stamp.ts'
import type { Database } from 'remix/data-table'

import { signatures } from './schema.generated.ts'
import { readInTurn, writeInTurn } from './turn.server.ts'

/**
 * The images of signatures, each under the sha256 of its bytes (`docs/signature.md`).
 *
 * A key can never come to mean other bytes, so the image may be cached for good, and the same image
 * uploaded twice is one row. Nothing deletes a row: an issued invoice prints the image it was
 * issued with.
 */
export type SignatureStore = {
  /** The image's bytes, or `null` when the key names none. */
  read(key: string): Promise<Uint8Array | null>
  /** Keeps an image and returns its key. The same bytes again change nothing. */
  store(bytes: Uint8Array): Promise<string>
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
        await transaction
          .query(signatures)
          .upsert({ bytes, key, stored_at: stamp(Temporal.Now.instant()) }, { update: {} })
        return key
      })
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
