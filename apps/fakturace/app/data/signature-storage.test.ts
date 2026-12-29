import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'remix/test'
import { createFsFileStorage } from 'remix/file-storage/fs'

import {
  readSignatureBytes,
  readSignatureFile,
  signatureDataUrl,
  signatureKey,
  storeSignature,
  type SignatureStore,
} from './signature-storage.server.ts'

/** The eight bytes every PNG starts with, plus enough to be a distinguishable file. */
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])
const OTHER_PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 9, 9, 9])

function temporaryStore() {
  let directory = mkdtempSync(join(tmpdir(), 'signatures-'))

  return {
    store: createFsFileStorage(directory) as SignatureStore,
    [Symbol.dispose]: () => rmSync(directory, { force: true, recursive: true }),
  }
}

describe('filing a signature', () => {
  it('keys it by the sha256 of its own bytes', async () => {
    using storage = temporaryStore()

    assert.equal(await storeSignature(PNG, 'podpis.png', storage.store), signatureKey(PNG))
  })

  /*
   * The same reasoning `issuing_parties` is built on, one level down: the same image is
   * the same file, however many times somebody uploads it.
   */
  it('files the same image twice under one key', async () => {
    using storage = temporaryStore()

    let first = await storeSignature(PNG, 'podpis.png', storage.store)
    let second = await storeSignature(PNG, 'podpis-kopie.png', storage.store)

    assert.equal(first, second)
  })

  it('keeps two different images apart', async () => {
    using storage = temporaryStore()

    let first = await storeSignature(PNG, 'podpis.png', storage.store)
    let second = await storeSignature(OTHER_PNG, 'podpis.png', storage.store)

    assert.notEqual(first, second)
  })

  it('reads back exactly what was filed', async () => {
    using storage = temporaryStore()
    let key = await storeSignature(PNG, 'podpis.png', storage.store)

    assert.deepEqual(await readSignatureBytes(key, storage.store), PNG)
  })

  it('answers nothing for a key it never filed', async () => {
    using storage = temporaryStore()

    assert.equal(await readSignatureFile('0'.repeat(64), storage.store), null)
    assert.equal(await readSignatureBytes('0'.repeat(64), storage.store), null)
  })
})

/*
 * The guarantee the old design was built around, kept. Google's HTML-to-PDF converter
 * resolves no external images, so the document template still needs a `data:` URI —
 * what changed is that one is built at render time instead of being what every row
 * mentioning the issuer has to store.
 */
describe('handing a signature to the PDF template', () => {
  it('rebuilds the data URI the converter needs', async () => {
    using storage = temporaryStore()
    let key = await storeSignature(PNG, 'podpis.png', storage.store)

    let url = await signatureDataUrl(key, storage.store)

    assert.equal(url, `data:image/png;base64,${Buffer.from(PNG).toString('base64')}`)
  })

  it('says nothing when the bytes are gone', async () => {
    using storage = temporaryStore()

    assert.equal(await signatureDataUrl('0'.repeat(64), storage.store), null)
  })
})
