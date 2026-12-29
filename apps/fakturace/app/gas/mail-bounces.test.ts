import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it, type TestContext } from 'remix/test'

import { createAppsScriptMailBounces, createLocalMailBounces } from './mail-bounces.server.ts'

const ENDPOINT = {
  retryDelayMs: 0,
  secret: 'tajne',
  url: 'https://script.google.com/macros/s/b/exec',
}

describe('apps-script mail bounces', () => {
  function withResponse(testContext: TestContext, body: unknown) {
    testContext.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify(body)))
    return createAppsScriptMailBounces(ENDPOINT)
  }

  function capturing(testContext: TestContext, body: unknown) {
    let sent: unknown[] = []
    testContext.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
      let envelope = JSON.parse(init.body as string)
      sent.push(JSON.parse(envelope.payload))
      return new Response(JSON.stringify(body))
    })
    return { reader: createAppsScriptMailBounces(ENDPOINT), sent }
  }

  it('passes bounces through, including one with no recoverable address', async (testContext) => {
    let reader = withResponse(testContext, {
      bounces: [
        {
          at: '2026-07-29T08:00:00.000Z',
          failedRecipient: 'neexistuje@external.test',
          messageId: 'm1',
          snippet: 'Address not found',
          subject: 'Delivery Status Notification (Failure)',
        },
        {
          at: '2026-07-29T09:00:00.000Z',
          failedRecipient: null,
          messageId: 'm2',
          snippet: 'Mailbox full',
          subject: 'Undelivered Mail Returned to Sender',
        },
      ],
      ok: true,
    })

    let result = await reader.bounces(7)
    assert.equal(result.ok && result.bounces.length, 2)
    // Kept rather than filtered: showing that something failed beats showing nothing,
    // and a row with no address is still something a person can go and look at.
    assert.equal(result.ok && result.bounces[1]?.failedRecipient, null)
  })

  it('omits the window entirely when the caller does not set one', async (testContext) => {
    let { reader, sent } = capturing(testContext, { bounces: [], ok: true })
    await reader.bounces()

    assert.deepEqual(sent[0], { op: 'bounces' })
  })

  /*
   * Reading is not writing. Every other primitive in this app carries an idempotency key
   * because a repeat would file a second PDF or mail a second copy; sweeping a mailbox
   * twice returns what sweeping it once returned, so there is nothing to make idempotent
   * and a key here would be cargo.
   */
  it('carries no idempotency key', async (testContext) => {
    let { reader, sent } = capturing(testContext, { bounces: [], ok: true })
    await reader.bounces(30)

    assert.deepEqual(sent[0], { op: 'bounces', sinceDays: 30 })
  })

  it('signs the request rather than putting the secret in it', async (testContext) => {
    let bodies: string[] = []
    testContext.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
      bodies.push(init.body as string)
      return new Response(JSON.stringify({ bounces: [], ok: true }))
    })

    await createAppsScriptMailBounces(ENDPOINT).bounces()

    // The endpoint returns mailbox content, so it is squarely inside the blast radius of
    // a leaked secret — which is exactly why the secret must not travel to reach it.
    assert.equal(bodies[0]!.includes('tajne'), false)
    assert.deepEqual(Object.keys(JSON.parse(bodies[0]!)).sort(), [
      'payload',
      'signature',
      'timestamp',
    ])
  })
})

describe('local mail bounces', () => {
  /*
   * Inventing bounces would mean the app reacting to failures that never happened, and a
   * `Nedoručeno` nobody can explain is worse than no data at all.
   */
  it('reports no bounces rather than fabricating any', async () => {
    let result = await createLocalMailBounces().bounces()

    assert.deepEqual(result.ok && result.bounces, [])
  })
})
