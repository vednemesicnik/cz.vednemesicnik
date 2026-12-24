import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createHash } from 'node:crypto'
import { describe, it } from 'remix/test'

import {
  createFinalVersionPdfReader,
  type FinalVersionPdfRead,
  MAX_PDF_BYTES,
} from './final-version-pdf.server.ts'

const BYTES = new TextEncoder().encode('%PDF-1.4 Kavárna v knihovně')
const HASH = createHash('sha256').update(BYTES).digest('hex')

function read(answer: () => Promise<Response>, hash = HASH): Promise<FinalVersionPdfRead> {
  return createFinalVersionPdfReader({ accessToken: 'test-access-token', fetch: answer })(
    'pdf-1',
    hash,
  )
}

/** A body that never ends, which counts what was taken of it. */
function endless(): { body: ReadableStream<Uint8Array>; taken(): number } {
  let taken = 0
  let chunk = new Uint8Array(1024 * 1024)
  let body = new ReadableStream<Uint8Array>({
    pull(controller) {
      taken += chunk.byteLength
      controller.enqueue(chunk)
    },
  })
  return { body, taken: () => taken }
}

describe('the PDF of a final version for its e-mail', () => {
  it('is read as it is stored', async () => {
    let pdf = await read(async () => new Response(BYTES))
    assert.ok(pdf.kind === 'read')
    assert.deepEqual([...pdf.bytes], [...BYTES])
  })

  it('is never handed over with another fingerprint than the one that was marked', async () => {
    let pdf = await read(async () => new Response('%PDF-1.4 Something else'))
    assert.deepEqual(pdf, {
      error: 'The PDF on Drive is not the one that was marked.',
      kind: 'unusable',
    })
  })

  it('is told gone from a Drive that does not answer', async () => {
    let gone = await read(async () => Response.json({ error: {} }, { status: 404 }))
    assert.equal(gone.kind, 'unusable')
    let refused = await read(async () => Response.json({ error: {} }, { status: 403 }))
    assert.equal(refused.kind, 'unavailable')
    let silent = await read(async () => {
      throw new TypeError('fetch failed')
    })
    assert.equal(silent.kind, 'unavailable')
    let cut = new ReadableStream({
      start: (controller) => controller.error(new TypeError('terminated')),
    })
    assert.equal((await read(async () => new Response(cut))).kind, 'unavailable')
  })

  it('is read no further than its limit', async () => {
    let { body, taken } = endless()
    let pdf = await read(async () => new Response(body))
    assert.deepEqual(pdf, {
      error: 'The PDF of the final version is longer than 10 MB.',
      kind: 'unusable',
    })
    assert.ok(taken() <= MAX_PDF_BYTES + 3 * 1024 * 1024, `${taken()} bytes were taken`)
  })
})
