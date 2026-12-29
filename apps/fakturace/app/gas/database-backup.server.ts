import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import type { GasResult, SignedEndpoint } from './signed-request.server.ts'
import { postSigned } from './signed-request.server.ts'

/**
 * Filing a snapshot of the database, and asking when the last one landed.
 *
 * Two implementations behind one type, the same shape `InvoicePdf` uses:
 *
 * - **apps-script** — `SCRIPT__Drive__Database_Backup`. The real one.
 * - **local** — writes the snapshot to disk. For development, where there is no Drive.
 *
 * ## What this deliberately cannot do
 *
 * There is no read of the bytes and no delete, on either side. Both omissions are the
 * reason the backup is a deployment of its own rather than one more operation on the PDF
 * script: **one leaked secret must not be able to both corrupt the document archive and
 * destroy the way back.** So the bytes only ever travel outwards, and restoring means
 * taking the file out of Drive by hand — a person's decision, not something an `/exec`
 * URL can make.
 *
 * `latest` therefore answers metadata only, which is exactly what the one thing that reads
 * it needs. That thing is the heartbeat: this runs unattended, so **silence is the
 * dangerous failure mode**, and a backup that has been failing for three weeks is
 * otherwise discovered on the day it is needed.
 */

export type StoredSnapshot = {
  fileId: string
  fileUrl: string
  /**
   * True when this answer is a repeat: an earlier call with the same key filed the
   * snapshot and nothing was stored now.
   */
  idempotent?: boolean
  name: string
  /** Of the bytes actually filed. */
  sha256: string
  sizeBytes: number
}

export type Snapshot = {
  fileId: string
  fileUrl: string
  name: string
  /**
   * RFC 3339, from the store rather than from the name.
   *
   * A name is a claim about when a snapshot was *taken*; this says when one actually
   * **landed**, which is the question a heartbeat asks. A caller with a wrong clock must
   * not be able to make a real backup look missing, or a missing one look real.
   */
  on: string
  sizeBytes: number
}

export type SnapshotRequest = {
  /** The database file, base64. */
  bytes: string
  /**
   * The same value on every attempt at one backup run.
   *
   * Not optional, for the reason every write in this app gives: a retry after a timeout
   * carries a fresh signature, so this is the only thing that tells the far end two
   * attempts are one run. Without it a lost answer costs a duplicate of a multi-megabyte
   * file in the folder somebody has to read in an emergency.
   */
  idempotencyKey: string
  /** `billing-2026-08-03-0300.sqlite`. Letters, digits, `.`, `-`, `_`, ending `.sqlite`. */
  name: string
}

export type DatabaseBackup = {
  latest(): Promise<GasResult<{ snapshot: Snapshot | null }>>
  store(snapshot: SnapshotRequest): Promise<GasResult<StoredSnapshot>>
}

export function createAppsScriptDatabaseBackup(endpoint: SignedEndpoint): DatabaseBackup {
  return {
    async latest() {
      return postSigned<{ snapshot: Snapshot | null }>(endpoint, { op: 'latest' })
    },

    async store(snapshot) {
      return postSigned<StoredSnapshot>(endpoint, {
        bytes: snapshot.bytes,
        idempotencyKey: snapshot.idempotencyKey,
        name: snapshot.name,
        op: 'snapshot',
      })
    },
  }
}

function sha256Hex(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex')
}

/**
 * The development stand-in. Writes each snapshot into a directory, never overwriting —
 * which, along with never deleting, is the property that actually matters about the real
 * one.
 *
 * `directory` defaults under `tmp/`, which is already gitignored for the session store.
 * The files it leaves behind are real SQLite databases: opening one in a viewer is how you
 * check that a snapshot is a snapshot and not a truncated copy, which is the one thing
 * about this a local run can genuinely tell you.
 */
export function createLocalDatabaseBackup(options: { directory?: string } = {}): DatabaseBackup {
  let directory = resolve(options.directory ?? './tmp/backups')
  // Honoured locally too, so development behaves the way production does — a stand-in that
  // happily writes twice teaches the wrong thing about the code written against it.
  let remembered = new Map<string, StoredSnapshot>()

  return {
    async latest() {
      let names: string[]
      try {
        names = readdirSync(directory).filter((name) => name.endsWith('.sqlite'))
      } catch {
        // No directory yet is not a fault: nothing has ever been backed up here, which is
        // the same answer an empty Drive folder gives.
        return { ok: true, snapshot: null }
      }

      let newest: { name: string; on: Date } | null = null
      for (let name of names) {
        // By the file's own mtime rather than by its name, for the reason the type
        // documents: the question is when a snapshot landed, not what it claims.
        let on = statSync(join(directory, name)).mtime
        if (newest === null || on > newest.on) newest = { name, on }
      }

      if (newest === null) return { ok: true, snapshot: null }

      let path = join(directory, newest.name)
      return {
        ok: true,
        snapshot: {
          fileId: newest.name,
          fileUrl: pathToFileURL(path).href,
          name: newest.name,
          on: newest.on.toISOString(),
          sizeBytes: statSync(path).size,
        },
      }
    },

    async store(snapshot) {
      let previous = remembered.get(snapshot.idempotencyKey)
      if (previous !== undefined) return { ...previous, idempotent: true, ok: true }

      let bytes = Buffer.from(snapshot.bytes, 'base64')
      let path = join(directory, snapshot.name)

      mkdirSync(directory, { recursive: true })
      writeFileSync(path, bytes)

      let result: StoredSnapshot = {
        fileId: snapshot.name,
        fileUrl: pathToFileURL(path).href,
        name: snapshot.name,
        sha256: sha256Hex(bytes),
        sizeBytes: bytes.length,
      }
      remembered.set(snapshot.idempotencyKey, result)

      return { ...result, ok: true }
    },
  }
}
