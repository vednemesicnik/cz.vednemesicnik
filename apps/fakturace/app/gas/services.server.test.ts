import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { Environment } from '../environment.server.ts'
import { createGasServices, type GasServices } from './services.server.ts'

/** One call of each service, whatever it asks for. */
function callEach(services: GasServices) {
  return {
    INVOICE_PDF: () => services.pdf.fetchPdf('a-document'),
    MAIL_BOUNCES: () => services.bounces?.bounces(3),
    MAIL_SEND: () =>
      services.mail.send({
        htmlBody: '<p>Dobrý den</p>',
        idempotencyKey: 'one-act',
        subject: 'Faktura',
        to: 'odberatel@external.test',
      }),
  }
}

describe('createGasServices', () => {
  it('answers that a service without an address is unavailable, and asks nobody', async (testContext) => {
    let asked = testContext.mock.method(globalThis, 'fetch', async () => new Response())

    let services = createGasServices({ NODE_ENV: 'test' })
    assert.equal(services.bounces, null)
    let { INVOICE_PDF, MAIL_SEND } = callEach(services)
    for (let call of [INVOICE_PDF, MAIL_SEND]) {
      let answer = await call()
      assert.equal(answer.ok ? null : answer.error, 'unreachable')
    }

    assert.equal(asked.mock.calls.length, 0)
  })

  it('gives every call the same limit', async (testContext) => {
    let limits: number[] = []
    let limit = AbortSignal.timeout.bind(AbortSignal)
    testContext.mock.method(AbortSignal, 'timeout', (milliseconds: number) => {
      limits.push(milliseconds)
      return limit(milliseconds)
    })
    /* A refusal is settled, so no call is made twice. */
    testContext.mock.method(globalThis, 'fetch', async () =>
      Response.json({ error: 'unauthorized', ok: false }),
    )
    let names = Object.keys(callEach(createGasServices({ NODE_ENV: 'test' })))
    let environment: Environment = {
      ...Object.fromEntries(
        names.flatMap((name) => [
          [`GAS_${name}_SECRET`, 'fake-secret'],
          [`GAS_${name}_URL`, `https://script.google.test/${name}`],
        ]),
      ),
      NODE_ENV: 'test',
    }

    for (let call of Object.values(callEach(createGasServices(environment)))) await call()

    assert.deepEqual(limits, [30_000, 30_000, 30_000])
  })
})
