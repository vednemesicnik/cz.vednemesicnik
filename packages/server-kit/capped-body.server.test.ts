import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { readCappedBytes, readCappedText, readUploadedBytes } from './capped-body.server.ts'

/** A body of `size` bytes in chunks of 1 KiB, with no declared length. */
function streamOf(size: number): ReadableStream<Uint8Array> {
  let left = size
  return new ReadableStream({
    pull(controller) {
      if (left === 0) return controller.close()
      let chunk = Math.min(1024, left)
      left -= chunk
      controller.enqueue(new Uint8Array(chunk).fill(120))
    },
  })
}

describe('a capped body', () => {
  it('is read whole up to the limit', async () => {
    assert.equal(await readCappedText(new Response('{"cards":[]}'), 64), '{"cards":[]}')
    assert.equal((await readCappedText(new Response(streamOf(2048)), 2048))?.length, 2048)
    assert.equal(await readCappedText(new Response(null), 64), '')
    let bytes = await readCappedBytes(new Response(streamOf(1500)), 2048)
    assert.deepEqual(bytes, new Uint8Array(1500).fill(120))
  })

  it('is refused past the limit, declared or streamed', async () => {
    let declared = new Response('x', { headers: { 'Content-Length': '4097' } })
    assert.equal(await readCappedText(declared, 4096), null)
    assert.equal(await readCappedText(new Response(streamOf(4097)), 4096), null)
    let request = new Request('http://127.0.0.1/', { body: 'x'.repeat(5000), method: 'POST' })
    assert.equal(await readCappedText(request, 4096), null)
  })
})

describe('an uploaded file', () => {
  function upload(body: ReadableStream<Uint8Array>): Request {
    return new Request('http://127.0.0.1/', { body, duplex: 'half', method: 'POST' } as RequestInit)
  }

  it('is read whole up to the limit and refused past it', async () => {
    let options = { deadlineMs: 5000, limit: 2048 }
    assert.deepEqual(
      await readUploadedBytes(upload(streamOf(2048)), options),
      new Uint8Array(2048).fill(120),
    )
    assert.equal(await readUploadedBytes(upload(streamOf(2049)), options), 'too-large')
  })

  it('is cut when it stalls past the deadline or breaks off', async () => {
    let stalled = new ReadableStream<Uint8Array>({
      start: (controller) => controller.enqueue(new Uint8Array(8)),
    })
    assert.equal(await readUploadedBytes(upload(stalled), { deadlineMs: 20, limit: 64 }), 'cut')
    let broken = new ReadableStream<Uint8Array>({
      pull: (controller) => controller.error(new Error('gone')),
    })
    assert.equal(await readUploadedBytes(upload(broken), { deadlineMs: 5000, limit: 64 }), 'cut')
  })
})
