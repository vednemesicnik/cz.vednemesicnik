import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { inPrague } from '@vednemesicnik/server-kit/prague-time.ts'

import { stamp } from '../domain/time.ts'

/**
 * How long a task is kept after it was done or cancelled, and a board after it was closed
 * (`product.md` § Retention). Calendar years on Prague's clock.
 */
const KEPT_FOR = Temporal.Duration.from({ years: 3 })

/**
 * Deletes the tasks done or cancelled more than three years before `at`, with their links, solvers
 * and history, and the boards closed before then with everything on them, in one transaction. A task
 * that is neither done nor cancelled goes only with its board.
 *
 * Each condition stands in its `DELETE`, so nothing is deleted by a list read before.
 */
export function deleteExpiredTasks(database: Database, at: Temporal.Instant): Promise<void> {
  let before = stamp(inPrague(at).subtract(KEPT_FOR).toInstant())
  return oneAtATime(database, () =>
    database.transaction(async (transaction) => {
      /* A board's tasks and deleted-task lines name it without a cascade, so they go before it. */
      let expiredBoards = sql`SELECT id FROM boards WHERE closed_at < ${before}`
      await transaction.exec(sql`DELETE FROM deleted_tasks WHERE board_id IN (${expiredBoards})`)
      await transaction.exec(
        sql`DELETE FROM tasks
          WHERE done_at < ${before} OR cancelled_at < ${before} OR board_id IN (${expiredBoards})`,
      )
      await transaction.exec(sql`DELETE FROM boards WHERE closed_at < ${before}`)
    }),
  )
}
