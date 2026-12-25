import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { scanTypeOf } from './declaration-scan.ts'

describe('scanTypeOf', () => {
  it('knows a PDF, a JPEG and a PNG by their first bytes', () => {
    assert.equal(scanTypeOf(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])), 'application/pdf')
    assert.equal(scanTypeOf(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg')
    assert.equal(scanTypeOf(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d])), 'image/png')
  })

  it('refuses text named .pdf, and a file too short to tell', () => {
    assert.equal(scanTypeOf(new TextEncoder().encode('Toto není PDF.')), null)
    assert.equal(scanTypeOf(new Uint8Array([0x25, 0x50])), null)
    assert.equal(scanTypeOf(new Uint8Array()), null)
  })
})
