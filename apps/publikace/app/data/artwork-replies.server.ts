import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'
import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { mayArchive } from '../domain/artwork.ts'
import {
  type BatchReport,
  CLAIM_LIMIT,
  CLAIM_MINUTES,
  decideReport,
  type ReportDecision,
} from '../domain/reply-check.ts'
import { stamp } from '../domain/time.ts'
import { batchById, type ListedBatch, listed } from './artworks.server.ts'
import { applyConsentPatch } from './consent-patch.server.ts'

/** The batches whose replies the app reads, and what a reply does to each. */

/** A batch a run asks about, with what the archived PDF says and where it goes. */
export type OpenBatch = ListedBatch & {
  /** `null` when the article's or the group's `Licence` was found missing. */
  licencesFolderId: string | null
  /**
   * The name the batch's request was last sent under, which its subject carries; the holder's name
   * for a batch sent before the app kept it.
   */
  requestName: string
}

/** A consent whose conversation belongs in `Licence` and is not there yet. */
export type DueArchive = {
  batchId: string
  /** Whether it is a consent because a person said so (_Je to souhlas_). */
  isVerified: boolean
}

export type ArtworkRepliesStore = {
  /**
   * The batches to ask about, at most `CLAIM_LIMIT`, the least recently checked first: committed,
   * not yet approved, in an issue that is not closed, _Chyba_ and discarded ones included (`01b`).
   * A batch of a removed article is never asked about: its reply stays in `publikace@` (`12z`).
   *
   * One a run of the script took in the last `CLAIM_MINUTES` waits: that run may be archiving it.
   */
  listOpen(at: Temporal.Instant): Promise<OpenBatch[]>
  /** What one report does to its batch; `null` for a batch that is gone. */
  record(
    batchId: string,
    report: BatchReport,
    at: Temporal.Instant,
  ): Promise<ReportDecision['answer'] | null>
  /**
   * What the replies of a whole run do, written down together before anything is archived. Gives
   * back the consents to archive, as the batches stand once the replies are written.
   */
  recordReplies(
    reports: ReadonlyMap<string, BatchReport>,
    at: Temporal.Instant,
  ): Promise<DueArchive[]>
}

async function recordOne(
  transaction: Database,
  batchId: string,
  report: BatchReport,
  at: Temporal.Instant,
): Promise<ReportDecision['answer'] | null> {
  let batch = await batchById(transaction, batchId)
  if (batch === null) return null
  let decision = decideReport(batch, report, at)
  await applyConsentPatch(transaction, 'batches', batchId, decision.patch)
  return decision.answer
}

export function createArtworkRepliesStore(database: Database): ArtworkRepliesStore {
  return {
    async listOpen(at) {
      let lease = stamp(at.subtract({ minutes: CLAIM_MINUTES }))
      /* In SQL, for the left joins and the order by an expression and `rowid`. */
      let result = await database.exec(
        sql`SELECT b.*, coalesce(ar.name, g.name) AS holder_name, NULL AS holder_folder_id,
            NULL AS holder_licences_folder_id,
            coalesce(b.sent_holder_name, ar.name, g.name) AS request_name,
            CASE
              WHEN b.group_id IS NULL AND ar.licences_folder_missing_at IS NULL
                THEN ar.licences_folder_id
              WHEN b.group_id IS NOT NULL AND g.licences_folder_missing_at IS NULL
                THEN g.licences_folder_id
            END AS licences_folder_id
          FROM artwork_batches b
          LEFT JOIN articles ar ON ar.id = b.article_id
          LEFT JOIN artwork_groups g ON g.id = b.group_id
          JOIN issues i ON i.id = b.issue_id
          WHERE b.created_at IS NOT NULL AND b.approved_at IS NULL AND i.closed_at IS NULL
            AND (ar.id IS NULL OR ar.removed_at IS NULL)
            AND (g.id IS NULL OR g.removed_at IS NULL)
            AND (b.claimed_at IS NULL OR b.claimed_at < ${lease})
          ORDER BY coalesce(b.checked_at, ''), b.rowid
          LIMIT ${CLAIM_LIMIT}`,
      )
      let joined = (result.rows ?? []).map((row) => {
        let reader = readRow('artwork_batches', row)
        return {
          licencesFolderId: reader.optionalText('licences_folder_id'),
          requestName: reader.text('request_name'),
        }
      })
      let batches = await listed(database, result)
      return batches.flatMap((batch, index) => {
        let names = joined[index]
        return names === undefined ? [] : { ...batch, ...names }
      })
    },

    record(batchId, report, at) {
      return oneAtATime(database, () =>
        database.transaction((transaction) => recordOne(transaction, batchId, report, at)),
      )
    },

    recordReplies(reports, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let due: DueArchive[] = []
          for (let [batchId, report] of reports) {
            if ((await recordOne(transaction, batchId, report, at)) === null) continue
            if (report.state !== 'other_reply' && report.state !== 'reply_matches') continue
            let batch = await batchById(transaction, batchId)
            if (batch === null || batch.approvedAt !== null || !mayArchive(batch)) continue
            due.push({ batchId, isVerified: batch.consentVerifiedAt !== null })
          }
          return due
        }),
      )
    },
  }
}
