import { sql } from 'remix/data-table'

import type { ClauseStatus } from '../domain/approvals.ts'
import { optionalInstant } from '../domain/time.ts'
import { answeredAtOf } from './consent-patch.server.ts'
import type { ArticleClausesRow } from './schema.generated.ts'

/** What more than one store reads of an author's clause and of the marking it was made for. */

/** A standing marking, neither cancelled nor replaced, where `final_versions` is joined as `f`. */
export const STANDING_F = sql`f.cancelled_at IS NULL AND f.replaced_at IS NULL`

/** What `clauseState` reads of a clause's row. */
export function toClauseStatus(row: ArticleClausesRow): ClauseStatus {
  return {
    answeredAt: answeredAtOf(row),
    approvedAt: optionalInstant(row.approved_at),
    archiveFailedAt: optionalInstant(row.archive_failed_at),
    consentVerifiedAt: optionalInstant(row.consent_verified_at),
    isExactConsent: row.is_exact_consent,
    replyMessageId: row.reply_message_id,
    state: row.state,
  }
}
