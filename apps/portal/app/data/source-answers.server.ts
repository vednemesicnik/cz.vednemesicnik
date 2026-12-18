import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { parseStamp, stamp } from '../domain/time.ts'

/** A source's last answer for an address, its cards as `writeCards` wrote them. */
export type StoredAnswer = { cards: string; receivedAt: Temporal.Instant }

/**
 * The last answer of each source for each address (`architecture.md` § What it keeps), the
 * cards already read under the contract.
 */
export type SourceAnswerStore = {
  /** Drops the answer, when the source says nothing waits. */
  forget(email: string, source: string): Promise<void>
  /** Replaces the answer with one that passed the contract. */
  keep(email: string, source: string, cards: string, receivedAt: Temporal.Instant): Promise<void>
  read(email: string, source: string): Promise<StoredAnswer | null>
  /** Deletes the answers received before `before` (product decision 17); answers how many went. */
  sweep(before: Temporal.Instant): Promise<number>
}

export function createSourceAnswerStore(database: Database): SourceAnswerStore {
  return {
    async forget(email, source) {
      await oneAtATime(database, () =>
        database.exec(
          sql`DELETE FROM source_answers WHERE email = ${email} AND source = ${source}`,
        ),
      )
    },

    async keep(email, source, cards, receivedAt) {
      await oneAtATime(database, () =>
        database.exec(
          sql`INSERT INTO source_answers (email, source, cards, received_at)
            VALUES (${email}, ${source}, ${cards}, ${stamp(receivedAt)})
            ON CONFLICT (email, source) DO UPDATE SET
              cards = excluded.cards,
              received_at = excluded.received_at`,
        ),
      )
    },

    async read(email, source) {
      let result = await database.exec(
        sql`SELECT cards, received_at FROM source_answers
          WHERE email = ${email} AND source = ${source}`,
      )
      let row = result.rows?.[0]
      let receivedAt = parseStamp(row?.['received_at'])
      if (row === undefined || receivedAt === null) return null
      return { cards: String(row['cards']), receivedAt }
    },

    sweep(before) {
      return oneAtATime(database, async () => {
        let result = await database.exec(
          sql`DELETE FROM source_answers WHERE received_at < ${stamp(before)}`,
        )
        return result.affectedRows ?? 0
      })
    },
  }
}
