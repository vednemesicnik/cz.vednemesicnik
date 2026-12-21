import type { Database } from 'remix/data-table'
import { lt } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { stamp } from '../domain/time.ts'
import { sourceAnswers } from './schema.generated.ts'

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
      await oneAtATime(database, () => database.delete(sourceAnswers, { email, source }))
    },

    async keep(email, source, cards, receivedAt) {
      await oneAtATime(database, () =>
        database
          .query(sourceAnswers)
          .upsert({ cards, email, received_at: stamp(receivedAt), source }),
      )
    },

    async read(email, source) {
      let answer = await database.find(sourceAnswers, { email, source })
      if (answer === null) return null
      return { cards: answer.cards, receivedAt: Temporal.Instant.from(answer.received_at) }
    },

    sweep(before) {
      return oneAtATime(database, async () => {
        let receivedBefore = lt(sourceAnswers.received_at, stamp(before))
        return (await database.deleteMany(sourceAnswers, { where: receivedBefore })).affectedRows
      })
    },
  }
}
