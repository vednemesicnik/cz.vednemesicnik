import type { Database } from 'remix/data-table'

import type { BatchPatch } from '../domain/reply-check.ts'
import { storedReplyText } from '../domain/stored-reply.ts'
import { optionalInstant, stamp } from '../domain/time.ts'
import {
  articleClauses,
  type ArticleClausesRow,
  artworkBatches,
  type ArtworkBatchesRow,
  consentAnswers,
} from './schema.generated.ts'

/**
 * A report's patch on a consent request: a batch of artworks or an author's clause, whose consent
 * columns have the same names (`20261121120000_consent_replies`, `20261126120000_clause_replies`).
 */
export type ConsentTable = 'batches' | 'clauses'

type ConsentColumn =
  | 'approved_at'
  | 'archive_error'
  | 'archive_failed_at'
  | 'checked_at'
  | 'consent_file_id'
  | 'consent_verified_at'
  | 'consent_verified_by_email'
  | 'consent_verified_by_name'
  | 'is_exact_consent'
  | 'reply_message_id'
  | 'reply_received_at'
  | 'reply_text'
  | 'reply_thread_id'

type AnswerColumn = 'answered_at' | 'answered_message_id' | 'reply_message_id'

/** Picked from each table on its own, so a column only one of them has fails the typecheck. */
type ConsentChanges = Partial<
  Pick<ArticleClausesRow, ConsentColumn> & Pick<ArtworkBatchesRow, ConsentColumn>
>

/**
 * When an answer from _Ke kontrole_ went to the latest reply, read from a row of either table:
 * only while the message it answered is still the latest one (`20261202120000_consent_answers`).
 */
export function answeredAtOf(
  row: Pick<ArticleClausesRow, AnswerColumn> | Pick<ArtworkBatchesRow, AnswerColumn>,
): Temporal.Instant | null {
  let { answered_at: answeredAt, answered_message_id: answered } = row
  return answered === null || answered !== row.reply_message_id ? null : optionalInstant(answeredAt)
}

/** The caller's transaction keeps a request from ever showing half of it. */
export async function applyConsentPatch(
  transaction: Database,
  table: ConsentTable,
  id: string,
  patch: BatchPatch,
): Promise<void> {
  async function change(changes: ConsentChanges): Promise<void> {
    if (table === 'batches') {
      await transaction.updateMany(artworkBatches, changes, { where: { id } })
    } else {
      await transaction.updateMany(articleClauses, changes, { where: { id } })
    }
  }

  if (patch.isDecisionReset === true) {
    await change({
      archive_error: null,
      archive_failed_at: null,
      consent_verified_at: null,
      consent_verified_by_email: null,
      consent_verified_by_name: null,
    })
  }
  if (patch.reply !== undefined) {
    let { reply } = patch
    await change({
      is_exact_consent: reply.isExactConsent,
      reply_message_id: reply.messageId,
      reply_received_at: stamp(reply.receivedAt),
      reply_text: storedReplyText(reply.text),
      reply_thread_id: reply.threadId,
    })
  }
  if (patch.checkedAt !== undefined) await change({ checked_at: stamp(patch.checkedAt) })
  if (patch.archiveFailed !== undefined) {
    await change({
      archive_error: patch.archiveFailed.error.slice(0, 2000),
      archive_failed_at: stamp(patch.archiveFailed.at),
    })
  }
  /* The PDF in `Licence` is the proof from here on, so the reply's text goes, and the answers
     to it with their quotes (`13f`). */
  if (patch.approved !== undefined) {
    await change({
      approved_at: stamp(patch.approved.at),
      archive_error: null,
      archive_failed_at: null,
      consent_file_id: patch.approved.fileId,
      reply_text: null,
    })
    await transaction.deleteMany(consentAnswers, {
      where: table === 'batches' ? { batch_id: id } : { clause_id: id },
    })
  }
}
