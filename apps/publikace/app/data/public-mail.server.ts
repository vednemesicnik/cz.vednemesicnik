import type { Database } from 'remix/data-table'
import { gte } from 'remix/data-table'

import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { stamp } from '../domain/time.ts'
import { publicMailLog } from './schema.generated.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

/**
 * The e-mails public pages started and the editors resent, one row per recipient, for the cap of
 * the whole app (`02a`, _Ochrana_): the welcome e-mails of a new article and the consent requests.
 * It counts what the app asked the Mailer for, sent or not, since a request the Mailer never
 * confirmed may still have gone.
 */
export type PublicMailKind = 'consent' | 'welcome'

export type PublicMailLog = {
  /** E-mails started since a moment. */
  countSince(since: Temporal.Instant): Promise<number>
  record(kind: PublicMailKind, count: number, at: Temporal.Instant): Promise<void>
  /**
   * Takes `count` places under the cap of the day, or none when they do not fit. The count and the
   * rows are one step for the whole app, so sends in parallel, from either page, cannot all pass
   * the same count. A place taken stays taken when the send then fails: the cap errs on the side
   * of sending less.
   */
  reserve(
    kind: PublicMailKind,
    count: number,
    limit: { cap: number; since: Temporal.Instant },
    at: Temporal.Instant,
  ): Promise<boolean>
}

export function createPublicMailLog(database: Database): PublicMailLog {
  function countSince(since: Temporal.Instant): Promise<number> {
    return database.count(publicMailLog, { where: gte(publicMailLog.sent_at, stamp(since)) })
  }

  async function insertRows(
    kind: PublicMailKind,
    count: number,
    at: Temporal.Instant,
  ): Promise<void> {
    for (let index = 0; index < count; index += 1) {
      await database.create(publicMailLog, { id: newRowId(), kind, sent_at: stamp(at) })
    }
  }

  return {
    countSince,
    record(kind, count, at) {
      return oneAtATime(database, () => insertRows(kind, count, at))
    },
    reserve(kind, count, limit, at) {
      return oneAtATime(database, async () => {
        if ((await countSince(limit.since)) + count > limit.cap) return false
        await insertRows(kind, count, at)
        return true
      })
    },
  }
}
