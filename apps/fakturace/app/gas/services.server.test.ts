import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { Environment } from '../environment.server.ts'
import { createGasServices, type GasServices } from './services.server.ts'

/** One call of each service, whatever it asks for. */
function callEach(services: GasServices) {
  return {
    ACCOUNTING_EXPORT: () => services.accounting.status(2026),
    DATABASE_BACKUP: () => services.backup.latest(),
    INVOICE_PDF: () => services.pdf.fetchPdf('a-document'),
    MAIL_BOUNCES: () => services.bounces.bounces(3),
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

    for (let [name, call] of Object.entries(callEach(createGasServices({ NODE_ENV: 'test' })))) {
      let answer = await call()
      assert.equal(answer.ok ? null : answer.error, 'unreachable', name)
    }

    assert.equal(asked.mock.calls.length, 0)
  })

  it('gives a snapshot and a year of rows longer than the rest', async (testContext) => {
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

    let measured: Record<string, number | undefined> = {}
    for (let name of Object.keys(callEach(createGasServices({ NODE_ENV: 'test' })))) {
      let environment: Environment = {
        [`GAS_${name}_SECRET`]: 'fake-secret',
        [`GAS_${name}_URL`]: `https://script.google.test/${name}`,
        NODE_ENV: 'test',
      }
      let calls = callEach(createGasServices(environment))
      await calls[name as keyof typeof calls]()
      measured[name] = limits.at(-1)
    }

    assert.deepEqual(measured, {
      ACCOUNTING_EXPORT: 60_000,
      DATABASE_BACKUP: 120_000,
      INVOICE_PDF: 30_000,
      MAIL_BOUNCES: 30_000,
      MAIL_SEND: 30_000,
    })
    assert.equal(limits.length, 5)
  })
})
