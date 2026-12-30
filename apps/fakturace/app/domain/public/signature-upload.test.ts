import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  MAX_SIGNATURE_BYTES,
  readSignatureUpload,
  SIGNATURE_MISSING,
  SIGNATURE_REFUSED,
} from './signature-upload.ts'

const PNG_HEADER = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

describe('the upload of a signature', () => {
  it('hands the bytes of a PNG back untouched', () => {
    assert.deepEqual(readSignatureUpload(PNG_HEADER), { bytes: PNG_HEADER, ok: true })
  })

  it('refuses what only claims to be a PNG, and one over 500 kB', () => {
    let tooBig = new Uint8Array(MAX_SIGNATURE_BYTES + 1)
    tooBig.set(PNG_HEADER)
    let gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x00, 0x00, 0x00])

    for (let bytes of [gif, tooBig]) {
      assert.deepEqual(readSignatureUpload(bytes), { error: SIGNATURE_REFUSED, ok: false })
    }
  })

  it('asks for a file when none was sent', () => {
    assert.deepEqual(readSignatureUpload(new Uint8Array([])), {
      error: SIGNATURE_MISSING,
      ok: false,
    })
  })
})
