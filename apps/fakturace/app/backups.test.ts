import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { runBackup, snapshotName } from './backups.server.ts'
import { openDatabase } from './data/database.server.ts'
import type { DatabaseBackup, Snapshot } from './gas/database-backup.server.ts'
import { createFakeGasServices, type FakeGasServices } from './gas/fake-services.server.ts'

function temporaryDirectory() {
  let directory = mkdtempSync(join(tmpdir(), 'billing-backup-run-'))
  return {
    [Symbol.dispose]() {
      rmSync(directory, { force: true, recursive: true })
    },
    path: directory,
  }
}

/** A database with something in it, so a snapshot can be checked for content. */
async function aDatabase(): Promise<Database> {
  let { database } = openDatabase(':memory:')
  await database.exec(sql`CREATE TABLE invoices (number TEXT)`)
  await database.exec(sql`INSERT INTO invoices VALUES ('20260014')`)
  return database
}

/** The numbers of the invoices in the one snapshot `service` was handed, read back from a file. */
async function invoicesIn(service: FakeGasServices): Promise<string[]> {
  using directory = temporaryDirectory()
  let path = join(directory.path, 'snapshot.sqlite')
  writeFileSync(path, service.snapshots[0]!.bytes)
  let { database } = openDatabase(path)
  let { rows = [] } = await database.exec(sql`SELECT number FROM invoices ORDER BY rowid`)
  return rows.map((row) => String(row['number']))
}

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString()
}

/** A stand-in that answers whatever the test needs and records what it was asked. */
function service(options: {
  latest?: Snapshot | null
  latestFails?: string
  storeFails?: string
}): DatabaseBackup & { stored: { idempotencyKey: string; name: string }[] } {
  let stored: { idempotencyKey: string; name: string }[] = []

  return {
    stored,
    async latest() {
      if (options.latestFails !== undefined) {
        return {
          error: 'drive_unavailable',
          message: options.latestFails,
          ok: false,
          retryable: true,
        }
      }
      return { ok: true, snapshot: options.latest ?? null }
    },
    async store(snapshot) {
      stored.push({ idempotencyKey: snapshot.idempotencyKey, name: snapshot.name })
      if (options.storeFails !== undefined) {
        return {
          error: 'drive_unavailable',
          message: options.storeFails,
          ok: false,
          retryable: true,
        }
      }
      return {
        fileId: snapshot.name,
        fileUrl: `file:///${snapshot.name}`,
        name: snapshot.name,
        ok: true,
        sha256: 'ab',
        sizeBytes: Buffer.from(snapshot.bytes, 'base64').length,
      }
    },
  }
}

function aSnapshot(on: string): Snapshot {
  return { fileId: 'f', fileUrl: 'u', name: 'fakturace.sqlite', on, sizeBytes: 4096 }
}

describe('what a backup run decides', () => {
  it('files one when nothing has ever been filed', async () => {
    let backup = service({ latest: null })

    let outcome = await runBackup({ backup, database: await aDatabase(), name: 'billing-t.sqlite' })

    assert.equal(outcome.kind, 'filed')
    assert.equal(backup.stored.length, 1)
  })

  /*
   * The decision is read off the store, not off a timer in this process. That is what makes
   * a restart harmless: a server that comes up three times in a morning must not file three
   * snapshots, and one restarted at the wrong hour must not skip the day.
   */
  it('leaves a recent one alone', async () => {
    let backup = service({ latest: aSnapshot(hoursAgo(3)) })

    let outcome = await runBackup({ backup, database: await aDatabase() })

    assert.equal(outcome.kind, 'recent')
    assert.equal(backup.stored.length, 0)
  })

  it('files again once the newest has aged out', async () => {
    let backup = service({ latest: aSnapshot(hoursAgo(21)) })

    let outcome = await runBackup({ backup, database: await aDatabase(), name: 'billing-t.sqlite' })

    assert.equal(outcome.kind, 'filed')
  })

  /*
   * Taking one anyway would file a snapshot every hour for as long as Drive is out — and
   * the answer would be lost the same way, so nothing would be learned by it either.
   */
  it('files nothing when the store cannot be asked, and says why', async () => {
    let backup = service({ latestFails: 'Disk teď není dostupný.' })

    let outcome = await runBackup({ backup, database: await aDatabase() })

    assert.equal(outcome.kind, 'failed')
    assert.match(outcome.kind === 'failed' ? outcome.message : '', /Disk/)
    assert.equal(backup.stored.length, 0)
  })

  it('reports a refused write rather than pretending it landed', async () => {
    let backup = service({ latest: null, storeFails: 'Disk odmítl zápis.' })

    let outcome = await runBackup({ backup, database: await aDatabase(), name: 'billing-t.sqlite' })

    assert.equal(outcome.kind, 'failed')
  })

  /*
   * One key per run, derived from the name and therefore from the minute the snapshot was
   * taken. It is what lets the transport retry a lost answer without filing a duplicate of
   * a multi-megabyte file.
   */
  it('keys the write to the snapshot it is filing', async () => {
    let backup = service({ latest: null })

    await runBackup({ backup, database: await aDatabase(), name: 'billing-2026-08-03-0300.sqlite' })

    assert.deepEqual(backup.stored[0], {
      idempotencyKey: 'snapshot:billing-2026-08-03-0300.sqlite',
      name: 'billing-2026-08-03-0300.sqlite',
    })
  })
})

describe('what a backup run actually copies', () => {
  /*
   * The one thing worth proving about this feature: what lands is a database somebody can
   * open, not a truncated file that looks like one. A backup nobody verified is a backup
   * that fails on the day it matters.
   */
  it('files a database the rows can be read back out of', async () => {
    let services = createFakeGasServices()
    let { backup } = services

    let outcome = await runBackup({
      backup,
      database: await aDatabase(),
      name: 'billing-2026-08-03-0300.sqlite',
    })
    assert.equal(outcome.kind, 'filed')

    assert.deepEqual(await invoicesIn(services), ['20260014'])
  })

  /*
   * SQLite cannot copy the database while a transaction is open on its connection, so the
   * snapshot waits for the write and holds it whole.
   */
  it('waits for a write that is under way', async () => {
    let services = createFakeGasServices()
    let { backup } = services
    let database = await aDatabase()

    let writing = oneAtATime(database, () =>
      database.transaction(async (transaction) => {
        await transaction.exec(sql`INSERT INTO invoices VALUES ('20260015')`)
        await new Promise((resolve) => setTimeout(resolve, 20))
        await transaction.exec(sql`INSERT INTO invoices VALUES ('20260016')`)
      }),
    )
    let outcome = await runBackup({ backup, database, name: 'billing-t.sqlite' })
    await writing

    assert.equal(outcome.kind, 'filed')
    assert.deepEqual(await invoicesIn(services), ['20260014', '20260015', '20260016'])
  })

  it('writes nothing but the snapshot itself', async () => {
    let services = createFakeGasServices()
    let { backup } = services

    await runBackup({ backup, database: await aDatabase(), name: 'billing-2026-08-03-0300.sqlite' })

    assert.deepEqual(
      services.snapshots.map(({ name }) => name),
      ['billing-2026-08-03-0300.sqlite'],
    )
  })

  /* The copy on this machine holds every invoice, so it may not outlive the run. */
  it('leaves no copy behind, whether it was made or not', async () => {
    using directory = temporaryDirectory()
    let run = { backup: service({ latest: null }), temporaryFolder: directory.path }

    let outcome = await runBackup({ ...run, database: await aDatabase() })
    assert.equal(outcome.kind, 'filed')
    assert.deepEqual(readdirSync(directory.path), [])

    let broken = {
      async exec() {
        throw new Error('the disk is full')
      },
    } as unknown as Database
    let failed = await runBackup({ ...run, database: broken })
    assert.equal(failed.kind, 'failed')
    assert.deepEqual(readdirSync(directory.path), [])
  })
})

describe('what a snapshot is called', () => {
  /*
   * The name has to satisfy the script's own pattern — letters, digits, dot, dash,
   * underscore, ending `.sqlite` — or every run is refused as invalid_request, which is a
   * failure nobody would see until they went looking for a backup.
   */
  it('is a name the service will accept', () => {
    let name = snapshotName(Temporal.PlainDateTime.from('2026-08-03T03:00'))

    assert.equal(name, 'billing-2026-08-03-0300.sqlite')
    assert.match(name, /^[A-Za-z0-9._-]{1,120}\.sqlite$/)
  })

  it('distinguishes two runs on the same day', () => {
    assert.notEqual(
      snapshotName(Temporal.PlainDateTime.from('2026-08-03T03:00')),
      snapshotName(Temporal.PlainDateTime.from('2026-08-03T15:00')),
    )
  })
})
