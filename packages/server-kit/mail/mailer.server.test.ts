import { createHmac } from 'node:crypto'
import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { createMailer, isPermanentRefusal, type MailMessage } from './mailer.server.ts'

const ENDPOINT = { secret: 'test-secret', url: 'https://mailer.test/exec' }
const MESSAGE = {
  htmlBody: '<p>Dobrý den</p>',
  idempotencyKey: 'welcome:1:tereza.vlkova@external.test',
  name: 'Vedneměsíčník',
  subject: 'Vítejte',
  to: 'tereza.vlkova@external.test',
} satisfies MailMessage

describe('the Mailer', () => {
  it('sends the message in an envelope signed over the exact payload', async () => {
    let received: { payload: string; signature: string; timestamp: number } | null = null
    let mailer = createMailer(ENDPOINT, {
      fetch: async (_url, init) => {
        received = JSON.parse(String(init?.body))
        return Response.json({ ok: true })
      },
      now: () => 1_785_000_000,
    })

    let result = await mailer(MESSAGE)

    assert.deepEqual(result, { ok: true })
    assert.ok(received !== null)
    let { payload, signature, timestamp } = received as {
      payload: string
      signature: string
      timestamp: number
    }
    assert.equal(timestamp, 1_785_000_000)
    assert.deepEqual(JSON.parse(payload), MESSAGE)
    let expected = createHmac('sha256', 'test-secret')
      .update(`${timestamp}.${payload}`)
      .digest('hex')
    assert.equal(signature, expected)
  })

  it('reads a refusal from the body, which always comes with HTTP 200', async () => {
    let mailer = createMailer(ENDPOINT, {
      fetch: async () => Response.json({ error: 'invalid_recipient', ok: false }),
    })
    assert.deepEqual(await mailer(MESSAGE), { error: 'invalid_recipient', ok: false })
  })

  it('takes a reply the Mailer will not send into its thread as refused for good', async () => {
    let sent: unknown
    let mailer = createMailer(ENDPOINT, {
      fetch: async (_url, init) => {
        sent = JSON.parse(String(init?.body))
        return Response.json({ error: 'reply_not_allowed', ok: false })
      },
    })
    let result = await mailer({ ...MESSAGE, replyToMessageId: 'm-1' })
    assert.equal(isPermanentRefusal(result), true)
    let payload = JSON.parse((sent as { payload: string }).payload) as Record<string, unknown>
    assert.equal(payload['replyToMessageId'], 'm-1')
  })

  it('sends the Reply-To the message names', async () => {
    let sent: unknown
    let mailer = createMailer(ENDPOINT, {
      fetch: async (_url, init) => {
        sent = JSON.parse(String(init?.body))
        return Response.json({ ok: true })
      },
    })
    let result = await mailer({ ...MESSAGE, replyTo: 'petr.maly@external.test' })
    assert.equal(result.ok, true)
    let payload = JSON.parse((sent as { payload: string }).payload) as Record<string, unknown>
    assert.equal(payload['replyTo'], 'petr.maly@external.test')
  })

  it('sends a copy to the addresses the message names', async () => {
    let sent: unknown
    let mailer = createMailer(ENDPOINT, {
      fetch: async (_url, init) => {
        sent = JSON.parse(String(init?.body))
        return Response.json({ ok: true })
      },
    })
    let cc = 'reditel@external.test, ucetni@external.test'
    let result = await mailer({ ...MESSAGE, cc })
    assert.equal(result.ok, true)
    let payload = JSON.parse((sent as { payload: string }).payload) as Record<string, unknown>
    assert.equal(payload['cc'], cc)
  })

  it('turns a network failure into a refusal instead of throwing', async () => {
    let mailer = createMailer(ENDPOINT, {
      fetch: async () => {
        throw new TypeError('fetch failed')
      },
    })
    assert.equal((await mailer(MESSAGE)).ok, false)
  })
})
