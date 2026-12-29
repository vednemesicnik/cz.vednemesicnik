import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { signatures } from './schema.generated.ts'
import { createSignatureStore, signatureDataUrl, signatureKey } from './signatures.server.ts'
import { openTestDatabase } from './test-repository.server.ts'

/** The eight bytes every PNG starts with, plus enough to be a distinguishable image. */
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])
const OTHER_PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 9, 9, 9])

async function anEmptyStore() {
  let database = await openTestDatabase(null)
  return { database, store: createSignatureStore(database) }
}

describe('keeping a signature', () => {
  it('keys it by the sha256 of its own bytes', async () => {
    let { store } = await anEmptyStore()

    assert.equal(await store.store(PNG), signatureKey(PNG))
  })

  it('keeps the same image uploaded twice as one row', async () => {
    let { database, store } = await anEmptyStore()

    let first = await store.store(PNG)
    let second = await store.store(PNG)

    assert.equal(first, second)
    assert.equal(await database.count(signatures), 1)
  })

  it('keeps two different images apart', async () => {
    let { store } = await anEmptyStore()

    assert.notEqual(await store.store(PNG), await store.store(OTHER_PNG))
  })

  it('reads back exactly what was stored', async () => {
    let { store } = await anEmptyStore()

    assert.deepEqual(await store.read(await store.store(PNG)), PNG)
  })

  it('answers nothing for a key it never stored', async () => {
    let { store } = await anEmptyStore()

    assert.equal(await store.read('0'.repeat(64)), null)
  })
})

/* Google's HTML-to-PDF converter fetches no image, so the document carries it as a `data:` URI. */
describe('handing a signature to the PDF template', () => {
  it('builds the data URI the converter needs', async () => {
    let { store } = await anEmptyStore()

    assert.equal(
      await signatureDataUrl(await store.store(PNG), store),
      `data:image/png;base64,${Buffer.from(PNG).toString('base64')}`,
    )
  })

  it('says nothing when the key names no image', async () => {
    let { store } = await anEmptyStore()

    assert.equal(await signatureDataUrl('0'.repeat(64), store), null)
  })
})
