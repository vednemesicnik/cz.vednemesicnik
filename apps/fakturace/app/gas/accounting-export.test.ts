import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it, type TestContext } from 'remix/test'

import {
  createAppsScriptAccountingExport,
  createLocalAccountingExport,
} from './accounting-export.server.ts'

const ENDPOINT = {
  retryDelayMs: 0,
  secret: 'tajne',
  url: 'https://script.google.com/macros/s/x/exec',
}

const WRITTEN = { ok: true, on: '2026-08-03T01:00:00.000Z', rows: 2, url: 'https://sheet#gid=1' }

function temporaryDirectory() {
  let directory = mkdtempSync(join(tmpdir(), 'billing-export-'))
  return {
    [Symbol.dispose]() {
      rmSync(directory, { force: true, recursive: true })
    },
    path: directory,
  }
}

describe('apps-script accounting export', () => {
  function capturing(testContext: TestContext, body: unknown = WRITTEN) {
    let sent: Record<string, unknown>[] = []

    testContext.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
      let envelope = JSON.parse(String(init.body)) as { payload: string }
      sent.push(JSON.parse(envelope.payload))
      return new Response(JSON.stringify(body))
    })

    return { exporter: createAppsScriptAccountingExport(ENDPOINT), sent }
  }

  it('sends the year whole, header included', async (testContext) => {
    let { exporter, sent } = capturing(testContext)

    await exporter.replace({
      fingerprint: 'ab12',
      header: ['Číslo dokladu', 'Částka'],
      idempotencyKey: 'export:2026:ab12',
      parsedColumns: ['Částka'],
      rows: [['20260001', '1 000']],
      year: 2026,
    })

    assert.deepEqual(sent[0], {
      fingerprint: 'ab12',
      header: ['Číslo dokladu', 'Částka'],
      idempotencyKey: 'export:2026:ab12',
      op: 'export',
      parsedColumns: ['Částka'],
      rows: [['20260001', '1 000']],
      year: 2026,
    })
  })

  it('asks for a year’s state with nothing but the op and the year', async (testContext) => {
    let { exporter, sent } = capturing(testContext, { ok: true, state: null })
    await exporter.status(2026)

    assert.deepEqual(sent[0], { op: 'status', year: 2026 })
  })

  /*
   * A year that has never been written is an answer, not a refusal — and the app's response
   * to it is the same as to a fingerprint that differs. A failure would make it guess.
   */
  it('reads a never-written year as an answer rather than a failure', async (testContext) => {
    let { exporter } = capturing(testContext, { ok: true, state: null })
    let result = await exporter.status(2026)

    assert.equal(result.ok, true)
    assert.equal(result.ok && result.state, null)
  })

  it('never puts the secret in the request', async (testContext) => {
    let { exporter, sent } = capturing(testContext)
    await exporter.replace({
      fingerprint: 'a',
      header: ['A'],
      idempotencyKey: 'k',
      parsedColumns: [],
      rows: [],
      year: 2026,
    })

    assert.ok(!JSON.stringify(sent[0]).includes(ENDPOINT.secret))
  })

  /*
   * Retrying the same rows produces the same refusal — what fixes `too_many_rows` is a
   * smaller year or a bigger ceiling, and neither happens between two attempts.
   */
  it('separates a transient failure from a settled one', async (testContext) => {
    /*
     * One spy for the whole loop, answering out of `refusal`. Mocking per iteration would
     * stack them, and a stacked spy outlives the test — the rule *Test Mocks*.
     */
    let refusal = ''
    testContext.mock.method(console, 'error', () => {})
    testContext.mock.method(
      globalThis,
      'fetch',
      async () => new Response(JSON.stringify({ error: refusal, ok: false })),
    )

    for (let [error, retryable] of [
      ['sheets_unavailable', true],
      ['server_error', true],
      ['too_many_rows', false],
      ['unauthorized', false],
      ['invalid_request', false],
    ] as const) {
      refusal = error

      let result = await createAppsScriptAccountingExport(ENDPOINT).status(2026)

      assert.equal(result.ok === false && result.error, error)
      assert.equal(result.ok === false && result.retryable, retryable, error)
    }
  })

  it('reads a Czech sentence out of every failure', async (testContext) => {
    let { exporter } = capturing(testContext, { error: 'sheets_unavailable', ok: false })
    testContext.mock.method(console, 'error', () => {})

    let result = await exporter.status(2026)
    assert.match(result.ok === false ? result.message : '', /přehled/)
  })
})

describe('local accounting export', () => {
  it('writes the rows where a person can read them', async () => {
    using directory = temporaryDirectory()
    let exporter = createLocalAccountingExport({ directory: directory.path })

    await exporter.replace({
      fingerprint: 'ab12',
      header: ['Číslo dokladu', 'Částka'],
      idempotencyKey: 'export:2026:ab12',
      parsedColumns: [],
      rows: [['20260001', '1 000']],
      year: 2026,
    })

    assert.equal(
      readFileSync(join(directory.path, '2026.tsv'), 'utf8'),
      'Číslo dokladu\tČástka\n20260001\t1 000',
    )
  })

  /* The round trip the schedule depends on: what was written is what `status` answers. */
  it('answers with the fingerprint it last wrote', async () => {
    using directory = temporaryDirectory()
    let exporter = createLocalAccountingExport({ directory: directory.path })

    await exporter.replace({
      fingerprint: 'ab12',
      header: ['A'],
      idempotencyKey: 'k1',
      parsedColumns: [],
      rows: [['x']],
      year: 2026,
    })

    let state = await exporter.status(2026)
    assert.equal(state.ok && state.state?.fingerprint, 'ab12')
    assert.equal(state.ok && state.state?.rows, 1)
  })

  it('answers nothing for a year it has never written', async () => {
    using directory = temporaryDirectory()
    let exporter = createLocalAccountingExport({ directory: directory.path })

    let state = await exporter.status(2019)
    assert.equal(state.ok, true)
    assert.equal(state.ok && state.state, null)
  })

  /* Replace, never append: last year's longer table must not survive under this one. */
  it('replaces what was there rather than adding to it', async () => {
    using directory = temporaryDirectory()
    let exporter = createLocalAccountingExport({ directory: directory.path })

    await exporter.replace({
      fingerprint: 'a',
      header: ['A'],
      idempotencyKey: 'k1',
      parsedColumns: [],
      rows: [['1'], ['2'], ['3']],
      year: 2026,
    })
    await exporter.replace({
      fingerprint: 'b',
      header: ['A'],
      idempotencyKey: 'k2',
      parsedColumns: [],
      rows: [['1']],
      year: 2026,
    })

    assert.equal(readFileSync(join(directory.path, '2026.tsv'), 'utf8'), 'A\n1')
  })
})
