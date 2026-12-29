import type { GasResult, SignedEndpoint } from './signed-request.server.ts'
import { postSigned } from './signed-request.server.ts'

/**
 * Filing a snapshot of the database, and asking when the last one landed.
 *
 * `SCRIPT__Drive__Database_Backup` keeps them; the suite and the fake app use
 * `fake-services.server.ts`.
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

export function createAppsScriptDatabaseBackup(endpoint: SignedEndpoint | null): DatabaseBackup {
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
