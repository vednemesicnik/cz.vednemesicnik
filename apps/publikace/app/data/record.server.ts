import type { Database } from 'remix/data-table'
import { isNull, lte, or, sql } from 'remix/data-table'

import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'

import { isFullRewriteDue, type RegistryIssue, retryDelay } from '../domain/record.ts'
import { optionalInstant, stamp } from '../domain/time.ts'
import { recordMarks, type RecordMarksRow, recordRewrites } from './schema.generated.ts'

/**
 * The marks of the record queue (cz.vednemesicnik.publikace#111): which records are out of date, set by the triggers of
 * `20261130120000_record_queue` in the same transaction as the change they follow.
 */

export type RecordKind = 'evidence' | 'registry'

/** One record to write, and the `generation` its write was taken at. */
export type RecordMark = {
  attempts: number
  generation: number
  /** Empty for the Registr. */
  issueId: string
  kind: RecordKind
}

export type RecordStore = {
  /** Every complete issue's row in the Registr list, oldest first. */
  registryIssues(): Promise<RegistryIssue[]>
  /**
   * The marks a pass may write now: those that never failed first, so records that keep failing
   * cannot fill a pass, then Evidences before the Registr, since creating an Evidence marks the
   * Registr and one pass then carries both.
   */
  takeDue(at: Temporal.Instant, limit: number): Promise<RecordMark[]>
  /**
   * Removes the mark once its record is written, unless something changed meanwhile: `false`
   * then, and the next pass writes it again.
   */
  markWritten(mark: RecordMark): Promise<boolean>
  /** Puts the next try off by `retryDelay`, unless a change has reset the mark meanwhile. */
  markFailed(mark: RecordMark, at: Temporal.Instant, error: string): Promise<void>
  /** The daily rewrite: marks every record when it is due, and says whether it did. */
  markAllIfDue(at: Temporal.Instant): Promise<boolean>
}

function toMark(row: RecordMarksRow): RecordMark {
  return {
    attempts: row.attempts,
    generation: row.generation,
    issueId: row.issue_id,
    kind: row.kind,
  }
}

/** The mark as it was taken: none once a change bumped its `generation`. */
function takenMark(mark: RecordMark) {
  return { generation: mark.generation, issue_id: mark.issueId, kind: mark.kind }
}

export function createRecordStore(database: Database): RecordStore {
  return {
    async registryIssues() {
      /* In SQL, because the builder has neither a subquery nor `rowid`. */
      let result = await database.exec(
        sql`SELECT i.name, i.folder_id, i.evidence_spreadsheet_id, i.closed_at, i.started_at,
              (SELECT l.key FROM links l WHERE l.issue_id = i.id AND l.kind = 'article'
               ORDER BY l.created_at DESC, l.rowid DESC LIMIT 1) AS link_key
            FROM issues i
            WHERE i.completed_at IS NOT NULL AND i.removed_at IS NULL
            ORDER BY i.started_at, i.rowid`,
      )
      return (result.rows ?? []).map((row) => {
        let issue = readRow('issues', row)
        return {
          articleLinkKey: issue.optionalText('link_key'),
          evidenceId: issue.optionalText('evidence_spreadsheet_id'),
          folderId: issue.optionalText('folder_id') ?? '',
          isClosed: issue.optionalStamp('closed_at') !== null,
          name: issue.text('name'),
          startedAt: issue.stamp('started_at'),
        }
      })
    },

    async takeDue(at, limit) {
      let rows = await database.findMany(recordMarks, {
        limit,
        /* `evidence` sorts before `registry`. */
        orderBy: [
          ['attempts', 'asc'],
          ['kind', 'asc'],
          ['issue_id', 'asc'],
        ],
        where: or(isNull(recordMarks.retry_at), lte(recordMarks.retry_at, stamp(at))),
      })
      return rows.map(toMark)
    },

    async markWritten(mark) {
      let result = await oneAtATime(database, () =>
        database.deleteMany(recordMarks, { where: takenMark(mark) }),
      )
      return result.affectedRows === 1
    },

    async markFailed(mark, at, error) {
      let attempts = mark.attempts + 1
      await oneAtATime(database, () =>
        database.updateMany(
          recordMarks,
          { attempts, last_error: error, retry_at: stamp(at.add(retryDelay(attempts))) },
          { where: takenMark(mark) },
        ),
      )
    },

    markAllIfDue(at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let rewrite = await transaction.find(recordRewrites, 1)
          let lastFullAt = optionalInstant(rewrite?.last_full_at ?? null)
          if (!isFullRewriteDue(lastFullAt, at)) return false

          /* In SQL, because the builder adds to no column and inserts from no `SELECT`. */
          await transaction.exec(
            sql`INSERT INTO record_marks (kind, issue_id)
              SELECT 'evidence', id FROM issues
              WHERE completed_at IS NOT NULL AND removed_at IS NULL
              ON CONFLICT (kind, issue_id) DO UPDATE
                SET generation = generation + 1, attempts = 0, retry_at = NULL, last_error = NULL`,
          )
          await transaction.exec(
            sql`INSERT INTO record_marks (kind, issue_id) VALUES ('registry', '')
              ON CONFLICT (kind, issue_id) DO UPDATE
                SET generation = generation + 1, attempts = 0, retry_at = NULL, last_error = NULL`,
          )
          await transaction.update(recordRewrites, 1, { last_full_at: stamp(at) })
          return true
        }),
      )
    },
  }
}
