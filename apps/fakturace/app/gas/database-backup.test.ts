import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it, type TestContext } from 'remix/test'

import {
  createAppsScriptDatabaseBackup,
  createLocalDatabaseBackup,
} from './database-backup.server.ts'

const ENDPOINT = {
  retryDelayMs: 0,
  secret: 'tajne',
  url: 'https://script.google.com/macros/s/x/exec',
}

const FILED = {
  fileId: 'f1',
  fileUrl: 'u1',
  name: 'fakturace.sqlite',
  ok: true,
  sha256: 'ab',
  sizeBytes: 9,
}

function temporaryDirectory() {
  let directory = mkdtempSync(join(tmpdir(), 'billing-backup-'))
  return {
    [Symbol.dispose]() {
      rmSync(directory, { force: true, recursive: true })
    },
    path: directory,
  }
}

describe('apps-script database backup', () => {
  /** Captures what would have gone over the wire. */
  function capturing(testContext: TestContext, body: unknown = FILED) {
    let sent: Record<string, unknown>[] = []

    testContext.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
      let envelope = JSON.parse(String(init.body)) as { payload: string }
      sent.push(JSON.parse(envelope.payload))
      return new Response(JSON.stringify(body))
    })

    return { backup: createAppsScriptDatabaseBackup(ENDPOINT), sent }
  }

  it('sends the snapshot under its own op, with the key the caller gave', async (testContext) => {
    let { backup, sent } = capturing(testContext)

    await backup.store({
      bytes: 'AAAA',
      idempotencyKey: 'snapshot:billing-2026-08-03-0300.sqlite',
      name: 'billing-2026-08-03-0300.sqlite',
    })

    assert.deepEqual(sent[0], {
      bytes: 'AAAA',
      idempotencyKey: 'snapshot:billing-2026-08-03-0300.sqlite',
      name: 'billing-2026-08-03-0300.sqlite',
      op: 'snapshot',
    })
  })

  it('never puts the secret in the request', async (testContext) => {
    let { backup, sent } = capturing(testContext)
    await backup.store({ bytes: 'AAAA', idempotencyKey: 'k', name: 'b.sqlite' })

    // The bytes are the whole database; a credential travelling beside them would be in
    // every log that ever recorded one of these calls.
    assert.ok(!JSON.stringify(sent[0]).includes(ENDPOINT.secret))
  })

  it('asks for the heartbeat with nothing but the op', async (testContext) => {
    let { backup, sent } = capturing(testContext, { ok: true, snapshot: null })
    await backup.latest()

    assert.deepEqual(sent[0], { op: 'latest' })
  })

  /*
   * An empty archive is an answer, not a refusal: "no backup has ever been taken" is a
   * true state of a fresh deployment, and the app has a sentence for it. Collapsing it
   * into a failure would make it indistinguishable from Drive being unreachable — and
   * those two want opposite reactions.
   */
  it('reads an empty archive as an answer rather than a failure', async (testContext) => {
    let { backup } = capturing(testContext, { ok: true, snapshot: null })
    let result = await backup.latest()

    assert.equal(result.ok, true)
    assert.equal(result.ok && result.snapshot, null)
  })

  it('passes the heartbeat back as the store reported it', async (testContext) => {
    let { backup } = capturing(testContext, {
      ok: true,
      snapshot: {
        fileId: 'f',
        fileUrl: 'u',
        name: 'billing-2026-08-03-0300.sqlite',
        on: '2026-08-03T01:00:00.000Z',
        sizeBytes: 4096,
      },
    })

    let result = await backup.latest()
    assert.equal(result.ok && result.snapshot?.on, '2026-08-03T01:00:00.000Z')
    assert.equal(result.ok && result.snapshot?.sizeBytes, 4096)
  })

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
      ['drive_unavailable', true],
      ['server_error', true],
      ['unauthorized', false],
      ['invalid_request', false],
      ['stale_timestamp', false],
    ] as const) {
      refusal = error

      let result = await createAppsScriptDatabaseBackup(ENDPOINT).store({
        bytes: 'AAAA',
        idempotencyKey: 'k',
        name: 'b.sqlite',
      })

      assert.equal(result.ok === false && result.error, error)
      assert.equal(result.ok === false && result.retryable, retryable, error)
    }
  })
})

describe('local database backup', () => {
  it('writes the snapshot and hashes what it wrote', async () => {
    using directory = temporaryDirectory()
    let backup = createLocalDatabaseBackup({ directory: directory.path })

    let result = await backup.store({
      bytes: Buffer.from('SQLite format 3').toString('base64'),
      idempotencyKey: 'k1',
      name: 'billing-2026-08-03-0300.sqlite',
    })

    assert.equal(result.ok, true)
    assert.equal(
      readFileSync(join(directory.path, 'billing-2026-08-03-0300.sqlite'), 'utf8'),
      'SQLite format 3',
    )
    assert.equal(result.ok && result.sizeBytes, 15)
  })

  /* Nothing has ever been filed here — the same answer an empty Drive folder gives. */
  it('answers no snapshot for a directory that does not exist yet', async () => {
    using directory = temporaryDirectory()
    let backup = createLocalDatabaseBackup({ directory: join(directory.path, 'nikdy') })

    let result = await backup.latest()
    assert.equal(result.ok, true)
    assert.equal(result.ok && result.snapshot, null)
  })

  /*
   * By when the file landed, not by what it is called. A snapshot named for a date is
   * making a claim about when it was taken; the heartbeat asks a different question, and
   * a caller with a wrong clock must not be able to make a real backup look missing.
   */
  it('finds the newest snapshot by when it landed, not by its name', async () => {
    using directory = temporaryDirectory()
    let backup = createLocalDatabaseBackup({ directory: directory.path })

    writeFileSync(join(directory.path, 'billing-2030-01-01-0300.sqlite'), 'staré')
    writeFileSync(join(directory.path, 'billing-2026-08-03-0300.sqlite'), 'nové')

    // The one with the later name is made older than the one with the earlier name.
    let old = new Date('2026-07-01T00:00:00Z')
    utimesSync(join(directory.path, 'billing-2030-01-01-0300.sqlite'), old, old)

    let result = await backup.latest()
    assert.equal(result.ok && result.snapshot?.name, 'billing-2026-08-03-0300.sqlite')
  })

  /*
   * The stand-in honours the key too. A local implementation that happily writes twice
   * where the real one would not teaches the wrong thing about the code written against it.
   */
  it('answers a repeat with the first result instead of writing again', async () => {
    using directory = temporaryDirectory()
    let backup = createLocalDatabaseBackup({ directory: directory.path })

    let first = await backup.store({
      bytes: Buffer.from('první').toString('base64'),
      idempotencyKey: 'stejný-klíč',
      name: 'billing-2026-08-03-0300.sqlite',
    })
    let repeat = await backup.store({
      bytes: Buffer.from('přepsáno').toString('base64'),
      idempotencyKey: 'stejný-klíč',
      name: 'billing-2026-08-03-0300.sqlite',
    })

    assert.equal(repeat.ok && repeat.idempotent, true)
    assert.equal(repeat.ok && repeat.sha256, first.ok && first.sha256)
    assert.equal(
      readFileSync(join(directory.path, 'billing-2026-08-03-0300.sqlite'), 'utf8'),
      'první',
    )
  })
})
