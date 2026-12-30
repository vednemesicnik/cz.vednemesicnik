import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it, type TestContext } from 'remix/test'

import type { InvoiceMessage } from './mail-send.server.ts'
import { createAppsScriptMailSend } from './mail-send.server.ts'

const ENDPOINT = {
  retryDelayMs: 0,
  secret: 'tajne',
  url: 'https://script.google.com/macros/s/y/exec',
}

let keys = 0

/**
 * A message with a key of its own.
 *
 * A shared constant would not do: every send here would carry the same key, and the
 * service would correctly treat the second one as a repeat — so the tests would be exercising
 * the deduplication rather than what they claim to.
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

describe('apps-script mail send', () => {
  function capturing(testContext: TestContext, body: unknown = { ok: true }) {
    let sent: Record<string, unknown>[] = []

    testContext.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
      let envelope = JSON.parse(String(init.body)) as { payload: string }
      sent.push(JSON.parse(envelope.payload))
      return new Response(JSON.stringify(body))
    })

    return { delivery: createAppsScriptMailSend(ENDPOINT), sent }
  }

  it('leaves out the optional fields it was not given', async (testContext) => {
    let { delivery, sent } = capturing(testContext)
    await delivery.send(message())

    // Rather than sending explicit nulls, which the script would have to special-case.
    assert.deepEqual(Object.keys(sent[0]!).toSorted(), [
      'htmlBody',
      'idempotencyKey',
      'name',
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
   * About one call in seven to `/exec` was measured to answer 404 while the script worked. The key
   * is what makes the second try safe: the script mails nobody twice under one.
   */
  it('tries once more under the same key when no answer came', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let keys: unknown[] = []
    testContext.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
      let { payload } = JSON.parse(String(init.body)) as { payload: string }
      keys.push((JSON.parse(payload) as InvoiceMessage).idempotencyKey)
      return keys.length === 1 ? new Response('', { status: 404 }) : Response.json({ ok: true })
    })

    let result = await createAppsScriptMailSend(ENDPOINT).send(message({ idempotencyKey: 'once' }))

    assert.deepEqual(result, { ok: true })
    assert.deepEqual(keys, ['once', 'once'])
  })

  it('gives up after the second try, in words for the person at the screen', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let asked = testContext.mock.method(globalThis, 'fetch', async () => {
      throw new TypeError('fetch failed')
    })

    let result = await createAppsScriptMailSend(ENDPOINT).send(message())

    assert.equal(asked.mock.calls.length, 2)
    assert.equal(
      result.ok ? null : result.message,
      'Služba Google teď není dostupná. Zkuste to prosím za chvíli znovu.',
    )
  })

  it('does not repeat what the Mailer refused for good', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let asked = testContext.mock.method(globalThis, 'fetch', async () =>
      Response.json({ error: 'invalid_recipient', ok: false }),
    )

    let result = await createAppsScriptMailSend(ENDPOINT).send(message())

    assert.equal(asked.mock.calls.length, 1)
    assert.match(result.ok ? '' : result.message, /adresa příjemce není platná/)
  })

  it('sends the key the caller gave, unchanged', async (testContext) => {
    let { delivery, sent } = capturing(testContext)
    await delivery.send(message({ idempotencyKey: 'faktura-20260014-odeslani-1' }))

    // Not derived from the content: re-sending after a bounce repair has identical bytes
    // and is a different send, which only the caller can know.
    assert.equal(sent[0]!['idempotencyKey'], 'faktura-20260014-odeslani-1')
  })
})
