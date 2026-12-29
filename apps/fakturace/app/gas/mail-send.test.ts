import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it, type TestContext } from 'remix/test'

import type { InvoiceMessage } from './mail-send.server.ts'
import { createAppsScriptMailSend, createLocalMailSend } from './mail-send.server.ts'

const ENDPOINT = {
  retryDelayMs: 0,
  secret: 'tajne',
  url: 'https://script.google.com/macros/s/y/exec',
}

let keys = 0

/**
 * A message with a key of its own.
 *
 * A shared constant would not do: every send here would carry the same key, and both the
 * real client and the local stand-in would correctly treat the second one as a repeat —
 * so the tests would be exercising the deduplication rather than what they claim to.
 */
function message(overrides: Partial<InvoiceMessage> = {}): InvoiceMessage {
  keys += 1
  return {
    htmlBody: '<p>Dobrý den,</p><p>v příloze posíláme fakturu.</p>',
    idempotencyKey: `send-${keys}`,
    subject: 'Faktura 20260014',
    to: 'ucetni@external.test',
    ...overrides,
  }
}

function temporaryDirectory() {
  let directory = mkdtempSync(join(tmpdir(), 'billing-mail-'))
  return {
    [Symbol.dispose]() {
      rmSync(directory, { force: true, recursive: true })
    },
    path: directory,
  }
}

describe('apps-script mail send', () => {
  function withResponse(testContext: TestContext, body: unknown, init: ResponseInit = {}) {
    testContext.mock.method(
      globalThis,
      'fetch',
      async () => new Response(JSON.stringify(body), init),
    )
    return createAppsScriptMailSend(ENDPOINT)
  }

  function capturing(testContext: TestContext, body: unknown = { ok: true }) {
    let sent: Record<string, unknown>[] = []

    testContext.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
      let envelope = JSON.parse(String(init.body)) as { payload: string }
      sent.push(JSON.parse(envelope.payload))
      return new Response(JSON.stringify(body))
    })

    return { delivery: createAppsScriptMailSend(ENDPOINT), sent }
  }

  it('reports success without inventing a daily allowance', async (testContext) => {
    // The bespoke sender this replaces answered with `remainingQuota`. The Mailer is a
    // general service and answers `{ ok: true }`; there is no number to surface, and
    // making one up would be the one figure on screen that means nothing.
    let result = await withResponse(testContext, { ok: true }).send(message())

    assert.equal(result.ok, true)
    assert.equal(result.ok && 'remainingQuota' in result, false)
  })

  it('leaves out the optional fields it was not given', async (testContext) => {
    let { delivery, sent } = capturing(testContext)
    await delivery.send(message())

    // Rather than sending explicit nulls, which the script would have to special-case.
    assert.deepEqual(Object.keys(sent[0]!).toSorted(), [
      'htmlBody',
      'idempotencyKey',
      'subject',
      'to',
    ])
    // No `op`: the Mailer has one operation and does not discriminate. The bounce reader
    // does, and keeps its `op` — see mail-bounces.test.ts.
  })

  /*
   * The attachment travels as base64 because the mail deployment holds no Drive scope —
   * that separation is the reason a leaked mail secret cannot read every invoice filed,
   * and it is what lets the two scripts run under different Google accounts.
   */
  it('carries the PDF inline rather than as a Drive reference', async (testContext) => {
    let { delivery, sent } = capturing(testContext)
    await delivery.send(
      message({
        attachment: { bytes: 'JVBERi0=', name: 'Faktura 20260014.pdf' },
        cc: 'reditel@external.test',
      }),
    )

    // Mapped, not passed through: this app carries one PDF as { bytes, name }, while the
    // Mailer takes a LIST of { filename, mimeType, data } and knows nothing about
    // invoices. Keeping that translation in one place is why it is asserted here.
    assert.deepEqual(sent[0]!['attachments'], [
      {
        data: 'JVBERi0=',
        filename: 'Faktura 20260014.pdf',
        mimeType: 'application/pdf',
      },
    ])
    assert.ok(!('attachment' in sent[0]!), 'the singular form is this app’s shape, not the wire’s')
    assert.equal(sent[0]!['cc'], 'reditel@external.test')
    assert.ok(!('fileId' in sent[0]!), 'a file id would need a Drive scope on the mail script')
  })

  /*
   * A failed send is not a crash: the design's answer is to fall back to `K odeslání`
   * with a red supplementary line and let somebody try again.
   */
  it('marks a failed send retryable, and a rejected signature not', async (testContext) => {
    /*
     * Both refusals come out of one spy; a second `withResponse` would stack another on the
     * same method, and a stacked spy outlives the test — the rule *Test Mocks*.
     */
    let refusal = 'send_failed'
    testContext.mock.method(
      globalThis,
      'fetch',
      async () => new Response(JSON.stringify({ error: refusal, ok: false })),
    )
    let delivery = createAppsScriptMailSend(ENDPOINT)

    let failed = await delivery.send(message())
    assert.equal(failed.ok === false && failed.retryable, true)

    refusal = 'unauthorized'
    let rejected = await delivery.send(message())
    assert.equal(rejected.ok === false && rejected.retryable, false)
  })

  /*
   * The reason the key exists. A retry after a timeout must not mail the customer a second
   * copy, so the script answers with the first result and sends nothing.
   */
  it('passes a repeat through with the idempotent flag and mails nobody', async (testContext) => {
    let result = await withResponse(testContext, { idempotent: true, ok: true }).send(
      message({ idempotencyKey: 'send-fixed' }),
    )

    assert.equal(result.ok, true)
    assert.equal(result.ok && result.idempotent, true)
  })

  it('sends the key the caller gave, unchanged', async (testContext) => {
    let { delivery, sent } = capturing(testContext)
    await delivery.send(message({ idempotencyKey: 'faktura-20260014-odeslani-1' }))

    // Not derived from the content: re-sending after a bounce repair has identical bytes
    // and is a different send, which only the caller can know.
    assert.equal(sent[0]!['idempotencyKey'], 'faktura-20260014-odeslani-1')
  })
})

describe('local mail send', () => {
  it('writes the message to disk instead of sending it', async (testContext) => {
    using directory = temporaryDirectory()
    testContext.mock.method(console, 'log', () => {})

    let delivery = createLocalMailSend({ directory: directory.path })
    let result = await delivery.send(
      message({
        attachment: { bytes: Buffer.from('pdf-bytes').toString('base64'), name: 'F.pdf' },
        cc: 'reditel@external.test',
      }),
    )

    assert.equal(result.ok, true)

    let [file] = readdirSync(directory.path)
    let written = readFileSync(join(directory.path, file!), 'utf8')

    assert.match(written, /^To: ucetni@external\.test$/m)
    assert.match(written, /^Cc: reditel@external\.test$/m)
    assert.match(written, /^Subject: Faktura 20260014$/m)
    // Recorded by name and size; the base64 would bury the message it is attached to.
    assert.match(written, /^Attachment: F\.pdf \(9 B\)$/m)
    assert.match(written, /v příloze posíláme fakturu/)
  })

  it('names files so the folder reads in the order things were sent', async (testContext) => {
    using directory = temporaryDirectory()
    testContext.mock.method(console, 'log', () => {})

    let delivery = createLocalMailSend({ directory: directory.path })
    for (let index = 0; index < 11; index += 1) await delivery.send(message())

    let files = readdirSync(directory.path)
    // Zero-padded, so 10 does not sort between 1 and 2.
    assert.deepEqual(
      files.toSorted(),
      files.toSorted((one, other) => one.localeCompare(other)),
    )
    assert.ok(files.every((name) => /^\d{4}-/.test(name)))
  })

  /* The stand-in honours the key too, so development behaves the way production does. */
  it('does not write a repeat twice', async (testContext) => {
    using directory = temporaryDirectory()
    testContext.mock.method(console, 'log', () => {})

    let delivery = createLocalMailSend({ directory: directory.path })
    await delivery.send(message({ idempotencyKey: 'stejný-klíč' }))
    let repeat = await delivery.send(message({ idempotencyKey: 'stejný-klíč' }))

    assert.equal(repeat.ok && repeat.idempotent, true)
    assert.equal(readdirSync(directory.path).length, 1)
  })
})
