import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { hoursSinceInstant, now } from './domain/dates.ts'
import type { DatabaseBackup, Snapshot, StoredSnapshot } from './gas/database-backup.server.ts'

/**
 * The way back.
 *
 * Holding the data in SQLite rather than in a spreadsheet gives up the spreadsheet's free
 * version history. This is half of what replaces it — the other half is the append-only
 * document history the model already carries — and it is the reason
 * `SCRIPT__Drive__Database_Backup` exists as a deployment nothing else shares a secret
 * with.
 *
 * ## Why the store decides, and not a timer
 *
 * A plain "every 24 hours" interval measures from whenever the process last started, so a
 * server restarted each morning would either back up every morning or, with the wrong
 * offset, never. The state that matters is not in this process at all: it is **when a
 * snapshot last landed on Drive**, which survives restarts, deploys and a laptop being
 * shut.
 *
 * So the tick is hourly and cheap — it asks — and takes a snapshot only when the newest
 * one is older than {@link SNAPSHOT_INTERVAL_HOURS}. That makes restarts harmless rather
 * than significant, and it is the same shape the recurrence tick and the bounce sweep
 * already use: run redundantly, decide from durable state.
 *
 * It also means the heartbeat and the schedule read the same fact. A backup that has been
 * failing for three weeks is discovered exactly when it is needed, so the app has to be
 * able to ask out loud — `latest()` is what Nastavení shows.
 */

/** How often the schedule is checked. Redundant by design — see above. */
const TICK_INTERVAL_MS = 60 * 60 * 1000

/**
 * How old the newest snapshot has to be before another is taken.
 *
 * Twenty rather than twenty-four so that a nightly rhythm does not drift a little later
 * every day and eventually skip one: at 24 the run that starts at 03:00:30 finds a
 * snapshot 23 h 59 m old and waits another hour. The cost of the slack is that the backup
 * hour wanders; the cost of exactness would be a missing day nobody notices.
 */
const SNAPSHOT_INTERVAL_HOURS = 20

export type BackupOutcome =
  /** A snapshot was taken and filed. */
  | { filed: StoredSnapshot; kind: 'filed' }
  /** One landed recently enough that another would only be noise. */
  | { kind: 'recent'; snapshot: Snapshot }
  /** Nothing was filed, and the reason is worth saying out loud. */
  | { kind: 'failed'; message: string }

export type BackupRunOptions = {
  backup: DatabaseBackup
  /** The live connection the snapshot is taken from. */
  database: Database
  /** Overridable so a test does not depend on the clock. */
  name?: string
  /** Where the copy waits to be sent, the system's own folder by default. */
  temporaryFolder?: string
}

/** `billing-2026-08-03-0300.sqlite` — the moment it was taken, in Prague. */
export function snapshotName(at = now()): string {
  let stamp = at.toString({ smallestUnit: 'minute' }).replace('T', '-').replace(':', '')
  return `billing-${stamp}.sqlite`
}

/**
 * How old the newest snapshot is, in whole hours.
 *
 * A timestamp that cannot be read is treated as ancient rather than as fresh: it errs
 * towards one extra snapshot, which is the safe direction for the one feature whose
 * failure mode is having nothing.
 */
function hoursSince(on: string): number {
  return hoursSinceInstant(on) ?? Number.POSITIVE_INFINITY
}

/**
 * The whole database as the bytes of one SQLite file.
 *
 * `VACUUM INTO` writes a consistent copy, but cannot run while a transaction is open on the
 * connection, so it takes its turn between the writes. The copy holds every invoice, so it goes
 * into a folder only this user can read and is deleted as soon as it is read, or has failed.
 */
async function takeSnapshot(database: Database, temporaryFolder: string): Promise<Buffer> {
  let folder = await mkdtemp(join(temporaryFolder, 'fakturace-backup-'))
  try {
    let path = join(folder, 'snapshot.sqlite')
    await oneAtATime(database, () => database.exec(sql`VACUUM INTO ${path}`))
    return await readFile(path)
  } finally {
    await rm(folder, { force: true, recursive: true })
  }
}

/**
 * One pass: ask what is on Drive, and file a snapshot if the newest one has aged out.
 *
 * A service that cannot be reached ends the pass rather than being worked around. Taking a
 * snapshot anyway would mean filing one every hour for as long as Drive is unreachable —
 * and the answer would be lost in the same way, so nothing would be learned by it either.
 */
export async function runBackup(options: BackupRunOptions): Promise<BackupOutcome> {
  let latest = await options.backup.latest()
  if (!latest.ok) return { kind: 'failed', message: latest.message }

  if (latest.snapshot !== null && hoursSince(latest.snapshot.on) < SNAPSHOT_INTERVAL_HOURS) {
    return { kind: 'recent', snapshot: latest.snapshot }
  }

  let name = options.name ?? snapshotName()

  let bytes: string
  try {
    bytes = (await takeSnapshot(options.database, options.temporaryFolder ?? tmpdir())).toString(
      'base64',
    )
  } catch (error) {
    return { kind: 'failed', message: `Snímek databáze se nepodařilo pořídit: ${error}` }
  }

  /*
   * Derived from the name, which is derived from the minute the snapshot was taken. That
   * makes every attempt at one run carry one key — what `postSigned` needs to be allowed
   * to retry — while two deliberate runs an hour apart stay two.
   */
  let stored = await options.backup.store({ bytes, idempotencyKey: `snapshot:${name}`, name })
  if (!stored.ok) return { kind: 'failed', message: stored.message }

  return { filed: stored, kind: 'filed' }
}

export type BackupSchedulerOptions = {
  backup: DatabaseBackup
  database: Database
  /** Overridable so a test does not have to wait an hour. */
  intervalMs?: number
}

/**
 * Starts the schedule and returns the function that stops it.
 *
 * The first pass runs immediately, and costs one `latest` call when a backup is not due —
 * which is what makes a restart cheap rather than a reason to skip a night.
 *
 * A failing pass is logged and swallowed, for the reason the other two schedules give: a
 * transient Drive error must not take the whole application down with it. Unlike theirs,
 * a failure here is logged **every time**: this is the schedule whose silence is the
 * dangerous outcome, and the app says the same thing in Nastavení where somebody will see
 * it without reading a log.
 */
export function startBackupScheduler(options: BackupSchedulerOptions): () => void {
  let { backup: service, database, intervalMs = TICK_INTERVAL_MS } = options

  async function tick(): Promise<void> {
    try {
      let outcome = await runBackup({ backup: service, database })

      if (outcome.kind === 'filed') {
        console.log(
          `Záloha databáze uložena: ${outcome.filed.name} (${outcome.filed.sizeBytes} B).`,
        )
      } else if (outcome.kind === 'failed') {
        console.error(`Zálohu databáze se nepodařilo uložit. ${outcome.message}`)
      }
    } catch (error) {
      console.error('Zálohování databáze selhalo.', error)
    }
  }

  void tick()
  let timer = setInterval(() => void tick(), intervalMs)
  // The HTTP server is what keeps this process alive; the schedule should not extend it.
  timer.unref()

  return () => clearInterval(timer)
}
