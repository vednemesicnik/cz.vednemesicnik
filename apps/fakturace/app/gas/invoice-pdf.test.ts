import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createHmac } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it, type TestContext } from 'remix/test'

import { createAppsScriptInvoicePdf, createLocalInvoicePdf } from './invoice-pdf.server.ts'
import { signPayload } from './signed-request.server.ts'

const ENDPOINT = {
  retryDelayMs: 0,
  secret: 'tajne',
  url: 'https://script.google.com/macros/s/x/exec',
}

let keys = 0

/** A key of its own per call, so no test accidentally exercises the deduplication. */
function nextKey(): string {
  keys += 1
  return `render-${keys}`
}

function temporaryDirectory() {
  let directory = mkdtempSync(join(tmpdir(), 'billing-pdf-'))
  return {
    [Symbol.dispose]() {
      rmSync(directory, { force: true, recursive: true })
    },
    path: directory,
  }
}

describe('the signed envelope', () => {
  /** Captures what would have gone over the wire. */
  function capturing(
    testContext: TestContext,
    body: unknown = { fileId: 'f1', fileUrl: 'u', ok: true, sha256: 'abc' },
  ) {
    let sent: { envelope: Record<string, unknown>; url: string }[] = []

    testContext.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
      sent.push({ envelope: JSON.parse(String(init.body)), url })
      return new Response(JSON.stringify(body))
    })

    return { pdf: createAppsScriptInvoicePdf(ENDPOINT), sent }
  }

  it('signs the exact string it sends, not a re-serialised copy', async (testContext) => {
    let { pdf, sent } = capturing(testContext)
    await pdf.render({
      idempotencyKey: nextKey(),
      html: '<p>Faktura</p>',
      number: '20260014',
      name: 'faktura-20260014.pdf',
      version: 1,
    })

    let { payload, signature, timestamp } = sent[0]!.envelope as {
      payload: string
      signature: string
      timestamp: number
    }

    /*
     * The property the whole scheme rests on. If the far end had to re-serialise the
     * parsed payload to check the signature, JSON key order would have to match between
     * Node and Apps Script — so what is signed must be the bytes that travelled.
     */
    assert.equal(
      signature,
      createHmac('sha256', ENDPOINT.secret).update(`${timestamp}.${payload}`).digest('hex'),
    )
    assert.deepEqual(JSON.parse(payload), {
      html: '<p>Faktura</p>',
      idempotencyKey: 'render-1',
      number: '20260014',
      name: 'faktura-20260014.pdf',
      op: 'render',
      version: 1,
    })
  })

  /*
   * `SCRIPT__Drive__Invoice_Pdf#23`: the file to replace travels in the request, because
   * document identity is ours. Its **absence** is the other half of the contract — that is
   * how the script is told to file a new one — so an `undefined` must leave no key behind
   * rather than travel as a null the far side would have to interpret.
   */
  it('sends the file to replace, and sends nothing where there is none', async (testContext) => {
    let { pdf, sent } = capturing(testContext)
    await pdf.render({
      fileId: 'drive-file-1',
      idempotencyKey: nextKey(),
      html: '<p>x</p>',
      name: 'faktura-20260014.pdf',
      number: '20260014',
    })
    await pdf.render({
      idempotencyKey: nextKey(),
      html: '<p>x</p>',
      name: 'faktura-20260014.pdf',
      number: '20260014',
    })

    let payloads = sent.map((request) => JSON.parse(String(request.envelope['payload'])))

    assert.equal(payloads[0].fileId, 'drive-file-1')
    assert.ok(!('fileId' in payloads[1]), 'a first render carries no fileId at all')
  })

  it('never puts the secret in the request', async (testContext) => {
    let { pdf, sent } = capturing(testContext)
    await pdf.render({
      idempotencyKey: nextKey(),
      html: '<p>x</p>',
      name: 'faktura-20260014.pdf',
      number: '20260014',
    })

    // The point of moving off a shared secret: it stops travelling at all, so anything
    // that logs a request body has not captured the credential.
    assert.ok(!JSON.stringify(sent[0]!.envelope).includes(ENDPOINT.secret))
  })

  it('stamps a fresh timestamp, inside the signature', async (testContext) => {
    let { pdf, sent } = capturing(testContext)
    await pdf.render({
      idempotencyKey: nextKey(),
      html: '<p>x</p>',
      name: 'faktura-20260014.pdf',
      number: '20260014',
    })

    let { signature, payload, timestamp } = sent[0]!.envelope as {
      payload: string
      signature: string
      timestamp: number
    }

    assert.ok(Math.abs(Math.floor(Date.now() / 1000) - timestamp) < 5)
    // Changing the timestamp must invalidate the signature, or it would be decoration.
    assert.notEqual(signature, signPayload(ENDPOINT.secret, timestamp + 1, payload))
  })

  it('defaults to version 1 rather than leaving it out', async (testContext) => {
    let { pdf, sent } = capturing(testContext)
    await pdf.render({
      idempotencyKey: nextKey(),
      html: '<p>x</p>',
      name: 'faktura-20260014.pdf',
      number: '20260014',
    })

    assert.equal(JSON.parse(String((sent[0]!.envelope as { payload: string }).payload)).version, 1)
  })
})

describe('apps-script invoice PDF', () => {
  function withResponse(testContext: TestContext, body: unknown, init: ResponseInit = {}) {
    testContext.mock.method(
      globalThis,
      'fetch',
      async () => new Response(JSON.stringify(body), init),
    )
    return createAppsScriptInvoicePdf(ENDPOINT)
  }

  it('passes the filed document back', async (testContext) => {
    let pdf = withResponse(testContext, {
      fileId: 'file-1',
      fileUrl: 'https://drive/x',
      ok: true,
      sha256: 'ab12',
    })
    let result = await pdf.render({
      idempotencyKey: nextKey(),
      html: '<p>x</p>',
      number: '20260014',
      name: 'faktura-20260014.pdf',
    })

    assert.equal(result.ok, true)
    assert.equal(result.ok && result.fileId, 'file-1')
    assert.equal(result.ok && result.sha256, 'ab12')
  })

  it('reads a PDF back for attaching', async (testContext) => {
    let pdf = withResponse(testContext, {
      bytes: 'AAAA',
      fileId: 'f',
      fileUrl: 'u',
      name: 'n.pdf',
      ok: true,
      sha256: 'c3',
    })
    let result = await pdf.fetchPdf('f')

    assert.equal(result.ok && result.bytes, 'AAAA')
  })

  /*
   * The distinction that decides whether the app retries. "Drive is busy" is worth
   * trying again; "the signature was rejected" will be rejected identically forever and
   * retrying it only burns quota against a 30-a-day execution ceiling.
   */
  it('separates a transient failure from a settled one', async (testContext) => {
    for (let [error, retryable] of [
      ['drive_unavailable', true],
      ['server_error', true],
      ['unauthorized', false],
      ['invalid_request', false],
      ['stale_timestamp', false],
      ['not_found', false],
    ] as const) {
      let result = await withResponse(testContext, { error, ok: false }).render({
        idempotencyKey: nextKey(),
        html: '<p>x</p>',
        number: '20260014',
        name: 'faktura-20260014.pdf',
      })

      assert.equal(result.ok, false)
      assert.equal(result.ok === false && result.error, error)
      assert.equal(result.ok === false && result.retryable, retryable, error)
    }
  })

  it('reads a Czech sentence out of every failure', async (testContext) => {
    let result = await withResponse(testContext, { error: 'drive_unavailable', ok: false }).render({
      idempotencyKey: nextKey(),
      html: '<p>x</p>',
      number: '20260014',
      name: 'faktura-20260014.pdf',
    })

    assert.match(result.ok === false ? result.message : '', /Disk/)
  })

  /*
   * Apps Script always answers 200 — ContentService cannot set a status code — so a
   * non-200 means the request never reached the script, and an HTML body means the
   * deployment is broken or the URL is wrong. Both are common enough to be worth naming.
   */
  it('treats a non-200 and an HTML error page alike, and as retryable', async (testContext) => {
    /*
     * Both answers come out of one spy; a second one on `fetch` would stack, and a stacked
     * spy outlives the test — the rule *Test Mocks*.
     */
    let answer = () => new Response(JSON.stringify({ ok: true }), { status: 500 })
    testContext.mock.method(globalThis, 'fetch', async () => answer())

    let status = await createAppsScriptInvoicePdf(ENDPOINT).render({
      idempotencyKey: nextKey(),
      html: '<p>x</p>',
      number: '20260014',
      name: 'faktura-20260014.pdf',
    })
    assert.equal(status.ok === false && status.error, 'unreachable')

    answer = () => new Response('<html>Apps Script error</html>')
    let html = await createAppsScriptInvoicePdf(ENDPOINT).render({
      idempotencyKey: nextKey(),
      html: '<p>x</p>',
      number: '20260014',
      name: 'faktura-20260014.pdf',
    })

    assert.equal(html.ok === false && html.error, 'unreachable')
    assert.equal(html.ok === false && html.retryable, true)
  })

  it('treats an unreachable endpoint as retryable rather than throwing', async (testContext) => {
    testContext.mock.method(globalThis, 'fetch', async () => {
      throw new Error('ECONNREFUSED')
    })

    let result = await createAppsScriptInvoicePdf(ENDPOINT).render({
      idempotencyKey: nextKey(),
      html: '<p>x</p>',
      number: '20260014',
      name: 'faktura-20260014.pdf',
    })

    assert.equal(result.ok === false && result.error, 'unreachable')
    assert.equal(result.ok === false && result.retryable, true)
  })

  /* An unknown code is assumed transient: one wasted retry beats a permanent refusal. */
  it('treats an unrecognised error as retryable', async (testContext) => {
    let result = await withResponse(testContext, { error: 'something_new', ok: false }).render({
      idempotencyKey: nextKey(),
      html: '<p>x</p>',
      number: '20260014',
      name: 'faktura-20260014.pdf',
    })

    assert.equal(result.ok === false && result.retryable, true)
  })
})

describe('rendering is idempotent', () => {
  /*
   * The property the whole key exists for. A retry after a timeout must not file a second
   * document — and, just as importantly, must still learn the fileId, or the app cannot
   * tell "already done" from "never happened".
   */
  it('passes a repeat through with the first result and the idempotent flag', async (testContext) => {
    testContext.mock.method(
      globalThis,
      'fetch',
      async () =>
        new Response(
          JSON.stringify({
            fileId: 'file-1',
            fileUrl: 'https://drive/x',
            idempotent: true,
            ok: true,
            sha256: 'ab12',
          }),
        ),
    )

    let result = await createAppsScriptInvoicePdf(ENDPOINT).render({
      html: '<p>x</p>',
      idempotencyKey: 'render-fixed',
      number: '20260014',
      name: 'faktura-20260014.pdf',
    })

    assert.equal(result.ok, true)
    assert.equal(result.ok && result.idempotent, true)
    assert.equal(result.ok && result.fileId, 'file-1', 'the caller still learns where it went')
  })

  it('sends the key the caller gave, unchanged', async (testContext) => {
    let sent: Record<string, unknown> = {}
    testContext.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
      let envelope = JSON.parse(String(init.body)) as { payload: string }
      sent = JSON.parse(envelope.payload)
      return new Response(JSON.stringify({ fileId: 'f', fileUrl: 'u', ok: true, sha256: 'x' }))
    })

    await createAppsScriptInvoicePdf(ENDPOINT).render({
      html: '<p>x</p>',
      idempotencyKey: 'doklad-20260014-v2',
      number: '20260014',
      name: 'faktura-20260014.pdf',
      version: 2,
    })

    // Not derived, not rewritten: only the caller knows what one unit of work is.
    assert.equal(sent['idempotencyKey'], 'doklad-20260014-v2')
  })
})

describe('local invoice PDF', () => {
  it('writes the document and hashes what it wrote', async () => {
    using directory = temporaryDirectory()
    let pdf = createLocalInvoicePdf({ directory: directory.path })

    let result = await pdf.render({
      idempotencyKey: nextKey(),
      html: '<p>Faktura 20260014</p>',
      number: '20260014',
      name: 'faktura-20260014.pdf',
    })
    assert.equal(result.ok, true)

    let onDisk = readFileSync(join(directory.path, '20260014.html'), 'utf8')
    assert.equal(onDisk, '<p>Faktura 20260014</p>')

    let fetched = await pdf.fetchPdf(result.ok ? result.fileId : '')
    assert.equal(fetched.ok && fetched.sha256, result.ok && result.sha256)
  })

  /*
   * `.html` and the length of the HTML, because that is what is on the disk. A stand-in
   * that answered `20260014.pdf` here would be teaching the calling code a name no file
   * of its own has ever had.
   */
  it('reports the name it wrote and the size of what it wrote', async () => {
    using directory = temporaryDirectory()
    let pdf = createLocalInvoicePdf({ directory: directory.path })

    let result = await pdf.render({
      idempotencyKey: nextKey(),
      html: '<p>Faktura 20260014</p>',
      number: '20260014',
      name: 'faktura-20260014.pdf',
    })

    assert.equal(result.ok && result.name, '20260014.html')
    assert.equal(
      result.ok && result.sizeBytes,
      statSync(join(directory.path, '20260014.html')).size,
    )
  })

  /*
   * The property that actually matters about the real one, and the opposite of what it was
   * until `SCRIPT__Drive__Invoice_Pdf#23`: Drive keeps one file per document, so a re-render
   * given that file replaces its bytes and the previous render's are gone. A stand-in that
   * kept them would leave development disagreeing with production about the one fact the
   * versions card is written around.
   */
  it('writes the next version over the last, under the same id', async () => {
    using directory = temporaryDirectory()
    let pdf = createLocalInvoicePdf({ directory: directory.path })

    let first = await pdf.render({
      idempotencyKey: nextKey(),
      html: '<p>první</p>',
      number: '20260014',
      name: 'faktura-20260014.pdf',
      version: 1,
    })
    let second = await pdf.render({
      fileId: first.ok ? first.fileId : '',
      idempotencyKey: nextKey(),
      html: '<p>druhá</p>',
      number: '20260014',
      name: 'faktura-20260014.pdf',
      version: 2,
    })

    assert.equal(first.ok && first.fileId, second.ok && second.fileId)

    let fetched = await pdf.fetchPdf(first.ok ? first.fileId : '')
    assert.equal(
      Buffer.from(fetched.ok ? fetched.bytes : '', 'base64').toString('utf8'),
      '<p>druhá</p>',
      'the id the app stored against version 1 now serves version 2 — as it does on Drive',
    )
  })

  /*
   * The stand-in honours the key as well. A local implementation that happily writes twice
   * where the real one would not is a local implementation that teaches the wrong thing
   * about the code being written against it.
   */
  it('answers a repeat with the first result instead of writing again', async () => {
    using directory = temporaryDirectory()
    let pdf = createLocalInvoicePdf({ directory: directory.path })

    let first = await pdf.render({
      html: '<p>první</p>',
      idempotencyKey: 'stejný-klíč',
      number: '20260014',
      name: 'faktura-20260014.pdf',
    })
    let repeat = await pdf.render({
      html: '<p>přepsáno</p>',
      idempotencyKey: 'stejný-klíč',
      number: '20260014',
      name: 'faktura-20260014.pdf',
    })

    assert.equal(repeat.ok && repeat.idempotent, true)
    assert.equal(repeat.ok && repeat.fileId, first.ok && first.fileId)
    assert.equal(repeat.ok && repeat.sha256, first.ok && first.sha256)

    // And the second render did not touch the file.
    assert.equal(readFileSync(join(directory.path, '20260014.html'), 'utf8'), '<p>první</p>')
  })

  /* Same answer the real one gives for a trashed file, so both take the same branch. */
  it('answers not_found for a file that is not there', async () => {
    using directory = temporaryDirectory()
    let result = await createLocalInvoicePdf({ directory: directory.path }).fetchPdf('nope.html')

    assert.equal(result.ok === false && result.error, 'not_found')
    assert.equal(result.ok === false && result.retryable, false)
  })
})

/*
 * The transport, exercised through the PDF primitive because that is the caller whose
 * failure hurts most: a lost answer to a render leaves an issued invoice with no
 * document behind it.
 */
describe('posting through Apps Script', () => {
  /** Answers each call in turn, recording what it was asked. */
  function answering(testContext: TestContext, ...answers: (() => Response)[]) {
    let calls: { body: string | null; method: string; redirect: string; url: string }[] = []

    testContext.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit = {}) => {
      calls.push({
        body: init.body === undefined ? null : String(init.body),
        method: init.method ?? 'GET',
        redirect: init.redirect ?? 'follow',
        url,
      })
      let answer = answers[Math.min(calls.length, answers.length) - 1]
      return answer!()
    })

    return { calls, pdf: createAppsScriptInvoicePdf(ENDPOINT) }
  }

  const filed = () =>
    new Response(JSON.stringify({ fileId: 'f1', fileUrl: 'u1', ok: true, sha256: 'abc' }))

  const redirect = () =>
    new Response(null, {
      headers: { location: 'https://script.googleusercontent.com/macros/echo?user_content_key=k' },
      status: 302,
    })

  /*
   * `/exec` answers a POST with a 302 and the output lives at the other end of it. The
   * automatic walk was where every unexplained 404 came from, so the two hops are driven
   * from the client and each one is visible.
   */
  it('walks the redirect itself, and reads the output with a GET', async (testContext) => {
    let { calls, pdf } = answering(testContext, redirect, filed)

    let result = await pdf.render({
      html: '<p>x</p>',
      idempotencyKey: nextKey(),
      number: '20260014',
      name: 'faktura-20260014.pdf',
    })

    assert.equal(result.ok, true)
    assert.equal(calls.length, 2)
    assert.equal(calls[0]?.method, 'POST')
    assert.equal(calls[0]?.redirect, 'manual', 'the POST must not be followed automatically')
    assert.equal(calls[1]?.method, 'GET')
    assert.match(calls[1]?.url ?? '', /googleusercontent/)
    assert.equal(calls[1]?.body, null, 'nothing is re-sent to the second hop')
  })

  it('retries a transport failure once, and succeeds on the second attempt', async (testContext) => {
    let { calls, pdf } = answering(testContext, () => new Response('', { status: 404 }), filed)
    testContext.mock.method(console, 'error', () => {})

    let result = await pdf.render({
      html: '<p>x</p>',
      idempotencyKey: nextKey(),
      number: '20260014',
      name: 'faktura-20260014.pdf',
    })

    assert.equal(result.ok, true, 'the blip did not reach the caller')
    assert.equal(calls.length, 2)
  })

  /*
   * The property that makes retrying a write safe at all: both attempts carry the same
   * key, so a render that in fact succeeded the first time is recognised as a repeat
   * rather than filed twice.
   */
  it('carries one idempotency key across both attempts', async (testContext) => {
    let { calls, pdf } = answering(testContext, () => new Response('', { status: 404 }), filed)
    testContext.mock.method(console, 'error', () => {})

    await pdf.render({
      html: '<p>x</p>',
      idempotencyKey: 'render-retried',
      name: 'faktura-20260014.pdf',
      number: '20260014',
    })

    let keys = calls.map((call) => {
      let envelope = JSON.parse(call.body ?? '{}') as { payload: string }
      return (JSON.parse(envelope.payload) as { idempotencyKey: string }).idempotencyKey
    })

    assert.deepEqual(keys, ['render-retried', 'render-retried'])
  })

  /* A fresh timestamp per attempt, so a slow retry cannot fall out of the 300 s window. */
  it('signs each attempt on its own', async (testContext) => {
    let { calls, pdf } = answering(testContext, () => new Response('', { status: 404 }), filed)
    testContext.mock.method(console, 'error', () => {})

    await pdf.render({
      html: '<p>x</p>',
      idempotencyKey: nextKey(),
      name: 'faktura-20260014.pdf',
      number: '20260014',
    })

    let envelopes = calls.map(
      (call) =>
        JSON.parse(call.body ?? '{}') as { signature: string; payload: string; timestamp: number },
    )
    assert.equal(
      envelopes[1]?.signature,
      signPayload(ENDPOINT.secret, envelopes[1]!.timestamp, envelopes[1]!.payload),
    )
  })

  /* Retrying it would burn quota on an answer that is not going to change. */
  it('does not retry a settled refusal', async (testContext) => {
    let { calls, pdf } = answering(
      testContext,
      () => new Response(JSON.stringify({ error: 'unauthorized', ok: false })),
    )
    testContext.mock.method(console, 'error', () => {})

    let result = await pdf.render({
      html: '<p>x</p>',
      idempotencyKey: nextKey(),
      number: '20260014',
      name: 'faktura-20260014.pdf',
    })

    assert.equal(result.ok === false && result.error, 'unauthorized')
    assert.equal(calls.length, 1)
  })
})
