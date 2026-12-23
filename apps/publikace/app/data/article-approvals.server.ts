import type { Database } from 'remix/data-table'
import { and, inList, isNull, sql } from 'remix/data-table'

import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'

import {
  CLAIM_LIMIT,
  CLAIM_MINUTES,
  type ClauseOutcome,
  ERROR_TEXT_LIMIT,
  REPLY_CLAIM_LIMIT,
  sendKey,
} from '../domain/approvals.ts'
import { mayArchive } from '../domain/artwork.ts'
import {
  type BatchReport,
  decideReport,
  type DueArchive,
  type ReportDecision,
} from '../domain/reply-check.ts'
import { stamp } from '../domain/time.ts'
import { STANDING_F, toClauseStatus } from './clause-status.server.ts'
import { applyConsentPatch } from './consent-patch.server.ts'
import { joinedRows } from './joined-rows.server.ts'
import { articleClauses, type ArticleClausesRow, finalVersions } from './schema.generated.ts'

/**
 * The clauses of final versions the app sends to their authors, the replies it reads to them, and
 * what each result does to its clause. A clause is named by its key, which a corrected author's
 * clause gets anew: a result of the e-mail to the earlier address then finds nothing to change.
 */

/** A clause to send, with what its e-mail needs. */
export type ClauseToSend = {
  articleName: string
  authorEmail: string
  clauseKey: string
  issueName: string
  pdfFileId: string
  /** The PDF's sha256, which the e-mail quotes and which names the attachment. */
  pdfHash: string
  /**
   * The author had given consent to the earlier marking (_Souhlas udělen_, _Souhlas zaznamenán_
   * or a consent whose archive failed), so the e-mail opens with the `20f` lines for an author who
   * agreed (cz.vednemesicnik.publikace#101, `znor6hp8`). Implies `replacesEarlier`.
   */
  replacesAgreed: boolean
  /**
   * The clause replaces the same author's clause of an earlier marking that a run once took, so an
   * e-mail may have reached the author, and this one says it replaces it (`20f`, cz.vednemesicnik.publikace#90).
   */
  replacesEarlier: boolean
  /** Names this sending, a new one after _Poslat žádost znovu_ (`sendKey`). */
  sendKey: string
  signature: string
}

/** What became of one e-mail. */
export type ClauseSending = Pick<ClauseToSend, 'clauseKey' | 'sendKey'> & { outcome: ClauseOutcome }

/** A clause a run asks about, with what the archived PDF says and where it goes. */
export type OpenClause = {
  articleName: string
  authorEmail: string
  authorName: string
  clauseKey: string
  id: string
  /** `null` when the article's `Licence` was found missing. */
  licencesFolderId: string | null
}

export type ArticleApprovalsStore = {
  /** Whether `takeToSend` would give anything, without taking it. */
  hasToSend(at: Temporal.Instant): Promise<boolean>
  /**
   * Whether the clause still waits for the very e-mail `takeToSend` gave it to: no author
   * corrected, no newer version marked, no article removed and no issue closed meanwhile.
   */
  isStillToSend(clause: Pick<ClauseToSend, 'clauseKey' | 'sendKey'>): Promise<boolean>
  /**
   * The clauses whose reply to ask about, at most `REPLY_CLAIM_LIMIT`, the least recently checked
   * first: sent, or not confirmed by the Mailer (a copy may have arrived after all), not yet
   * approved, of a standing marking in an open issue.
   *
   * One a run of the script took in the last `CLAIM_MINUTES` waits: that run may be archiving it.
   */
  listOpen(at: Temporal.Instant): Promise<OpenClause[]>
  /** What one report does to its clause; `null` for a clause that is gone or waits to be sent. */
  record(
    clauseKey: string,
    report: BatchReport,
    at: Temporal.Instant,
  ): Promise<ReportDecision['answer'] | null>
  /**
   * What the replies of a whole run do, written down together before anything is archived. Gives
   * back the consents to archive, as the clauses stand once the replies are written.
   */
  recordReplies(
    reports: ReadonlyMap<string, BatchReport>,
    at: Temporal.Instant,
  ): Promise<DueArchive[]>
  /** What became of a run's e-mails, written down together. */
  recordSendings(sendings: readonly ClauseSending[], at: Temporal.Instant): Promise<void>
  /**
   * The clauses _K odeslání_ of standing markings in open issues, at most `CLAIM_LIMIT`, in the
   * order they were marked. Taking one ends its marking's way back for good (`15g`), before any
   * e-mail goes. The next run takes it again unless a result was written for it.
   *
   * One a run of the script took in the last `CLAIM_MINUTES` waits: that run may be sending it.
   */
  takeToSend(at: Temporal.Instant): Promise<ClauseToSend[]>
}

/**
 * An earlier clause `p` whose author gave consent, as `clauseState` reads _Souhlas udělen_,
 * _Souhlas k archivaci_ and a consent whose archive failed (cz.vednemesicnik.publikace#101).
 */
const GAVE_CONSENT_P = sql`(p.approved_at IS NOT NULL OR (p.state != 'pending' AND (
    p.archive_failed_at IS NOT NULL
    OR (p.reply_message_id IS NOT NULL
        AND (p.consent_verified_at IS NOT NULL OR p.is_exact_consent = 1))
  )))`

/** A clause `c` whose article, issue and marking let the app write to its author about it. */
const CURRENT_C = sql`${STANDING_F} AND i.closed_at IS NULL AND a.removed_at IS NULL`

function clauseByKey(database: Database, key: string): Promise<ArticleClausesRow | null> {
  return database.findOne(articleClauses, { where: { clause_key: key } })
}

async function recordOne(
  transaction: Database,
  clauseKey: string,
  report: BatchReport,
  at: Temporal.Instant,
): Promise<ReportDecision['answer'] | null> {
  let clause = await clauseByKey(transaction, clauseKey)
  /* A clause sent again meanwhile has no reply to the e-mail it waits for. */
  if (clause === null || clause.state === 'pending') return null
  let version = await transaction.find(finalVersions, clause.final_version_id)
  /* A newer version took this one's place during the run: the clause stays as it stood then, and
     nothing counts a conversation archived for it. */
  if (version !== null && version.replaced_at !== null) {
    return 'archive' in report && report.archive !== null && 'fileId' in report.archive
      ? 'superseded'
      : 'accepted'
  }
  let { answer, patch } = decideReport({ ...toClauseStatus(clause), discardedAt: null }, report, at)
  await applyConsentPatch(transaction, 'clauses', clause.id, patch)
  /* A reply to an e-mail the Mailer did not confirm shows that it went after all, by the time the
     reply came at the latest. */
  if (patch.reply !== undefined && clause.state === 'failed') {
    await transaction.update(articleClauses, clause.id, {
      error: null,
      sent_at: clause.sent_at ?? stamp(patch.reply.receivedAt),
      state: 'sent',
    })
  }
  return answer
}

/** The clauses that wait for an e-mail, in the order they were marked. */
async function idsToSend(
  database: Database,
  at: Temporal.Instant,
  limit: number,
): Promise<string[]> {
  let lease = stamp(at.subtract({ minutes: CLAIM_MINUTES }))
  /* In SQL, for `rowid`. */
  let result = await database.exec(
    sql`SELECT c.id FROM article_clauses c
      JOIN final_versions f ON f.id = c.final_version_id
      JOIN articles a ON a.id = c.article_id
      JOIN issues i ON i.id = a.issue_id
      WHERE c.state = 'pending' AND ${CURRENT_C}
        AND (c.claimed_at IS NULL OR c.claimed_at < ${lease})
      ORDER BY f.marked_at, c.rowid
      LIMIT ${limit}`,
  )
  return (result.rows ?? []).map((row) => readRow('article_clauses', row).text('id'))
}

/** Whether the clause's consent is to be archived now, and on whose word it is one. */
async function dueArchiveOf(transaction: Database, clauseKey: string): Promise<DueArchive | null> {
  let clause = await clauseByKey(transaction, clauseKey)
  if (clause === null || clause.approved_at !== null) return null
  let version = await transaction.find(finalVersions, clause.final_version_id)
  if (version === null || version.replaced_at !== null) return null
  let status = toClauseStatus(clause)
  if (!mayArchive({ ...status, discardedAt: null })) return null
  return { id: clauseKey, isVerified: status.consentVerifiedAt !== null }
}

export function createArticleApprovalsStore(database: Database): ArticleApprovalsStore {
  return {
    async hasToSend(at) {
      return (await idsToSend(database, at, 1)).length > 0
    },

    async isStillToSend({ clauseKey, sendKey: key }) {
      let result = await database.exec(
        sql`SELECT c.* FROM article_clauses c
          JOIN final_versions f ON f.id = c.final_version_id
          JOIN articles a ON a.id = c.article_id
          JOIN issues i ON i.id = a.issue_id
          WHERE c.clause_key = ${clauseKey} AND c.state = 'pending' AND ${CURRENT_C}`,
      )
      return joinedRows(articleClauses, result).some(
        ({ row }) => sendKey(row.clause_key, row.send_attempt) === key,
      )
    },

    async listOpen(at) {
      let lease = stamp(at.subtract({ minutes: CLAIM_MINUTES }))
      /* In SQL, for the order by an expression and `rowid`. */
      let result = await database.exec(
        sql`SELECT c.*, a.name AS article_name,
            CASE WHEN a.licences_folder_missing_at IS NULL THEN a.licences_folder_id END
              AS licences_folder_id
          FROM article_clauses c
          JOIN final_versions f ON f.id = c.final_version_id
          JOIN articles a ON a.id = c.article_id
          JOIN issues i ON i.id = a.issue_id
          WHERE c.state != 'pending' AND c.approved_at IS NULL AND ${CURRENT_C}
            AND (c.claimed_at IS NULL OR c.claimed_at < ${lease})
          ORDER BY coalesce(c.checked_at, ''), c.rowid
          LIMIT ${REPLY_CLAIM_LIMIT}`,
      )
      return joinedRows(articleClauses, result).map(({ joined, row }) => ({
        articleName: joined.text('article_name'),
        authorEmail: row.author_email,
        authorName: row.author_name,
        clauseKey: row.clause_key,
        id: row.id,
        licencesFolderId: joined.optionalText('licences_folder_id'),
      }))
    },

    record(clauseKey, report, at) {
      return oneAtATime(database, () =>
        database.transaction((transaction) => recordOne(transaction, clauseKey, report, at)),
      )
    },

    recordReplies(reports, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let due: DueArchive[] = []
          for (let [clauseKey, report] of reports) {
            if ((await recordOne(transaction, clauseKey, report, at)) === null) continue
            if (report.state !== 'other_reply' && report.state !== 'reply_matches') continue
            let archive = await dueArchiveOf(transaction, clauseKey)
            if (archive !== null) due.push(archive)
          }
          return due
        }),
      )
    },

    async recordSendings(sendings, at) {
      if (sendings.length === 0) return
      await oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          for (let { clauseKey, outcome, sendKey: key } of sendings) {
            let clause = await clauseByKey(transaction, clauseKey)
            if (clause === null || clause.state !== 'pending') continue
            if (sendKey(clause.clause_key, clause.send_attempt) !== key) continue
            await transaction.update(
              articleClauses,
              clause.id,
              outcome.kind === 'sent'
                ? { error: null, sent_at: stamp(at), state: 'sent' }
                : { error: outcome.error.slice(0, ERROR_TEXT_LIMIT), state: 'failed' },
            )
          }
        }),
      )
    },

    takeToSend(at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let ids = await idsToSend(transaction, at, CLAIM_LIMIT)
          if (ids.length === 0) return []
          /* The schema wants a claim's key beside its first time. */
          await transaction.updateMany(
            articleClauses,
            { claim_key: newKey() },
            { where: and(inList(articleClauses.id, ids), isNull(articleClauses.claim_key)) },
          )
          await transaction.updateMany(
            articleClauses,
            { first_claimed_at: stamp(at) },
            { where: and(inList(articleClauses.id, ids), isNull(articleClauses.first_claimed_at)) },
          )
          /* In SQL, for `rowid` and `EXISTS`. */
          let taken = await transaction.exec(
            sql`SELECT c.*, a.name AS article_name, i.name AS issue_name, f.pdf_file_id, f.pdf_hash,
                EXISTS (SELECT 1 FROM article_clauses p
                        WHERE p.id = c.replaces_clause_id AND p.first_claimed_at IS NOT NULL)
                  AS replaces_earlier,
                EXISTS (SELECT 1 FROM article_clauses p
                        WHERE p.id = c.replaces_clause_id AND ${GAVE_CONSENT_P})
                  AS replaces_agreed
              FROM article_clauses c
              JOIN final_versions f ON f.id = c.final_version_id
              JOIN articles a ON a.id = c.article_id
              JOIN issues i ON i.id = a.issue_id
              WHERE c.id IN (SELECT value FROM json_each(${JSON.stringify(ids)}))
              ORDER BY f.marked_at, c.rowid`,
          )
          return joinedRows(articleClauses, taken).map(({ joined, row }) => ({
            articleName: joined.text('article_name'),
            authorEmail: row.author_email,
            clauseKey: row.clause_key,
            issueName: joined.text('issue_name'),
            pdfFileId: joined.text('pdf_file_id'),
            pdfHash: joined.text('pdf_hash'),
            replacesAgreed: joined.bool('replaces_agreed'),
            replacesEarlier: joined.bool('replaces_earlier'),
            sendKey: sendKey(row.clause_key, row.send_attempt),
            signature: row.signature,
          }))
        }),
      )
    },
  }
}
