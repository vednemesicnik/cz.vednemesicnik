import type { Database } from 'remix/data-table'
import { gt, lte } from 'remix/data-table'

import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import {
  type ContributionKind,
  type Dismissal,
  rosterEmail,
  suggestedSince,
} from '../domain/suggestions.ts'
import { stamp } from '../domain/time.ts'
import { readContributions } from './contributions.server.ts'
import { rosterDismissals, rosterEmails } from './schema.generated.ts'

/** The addresses not to propose for the roster, read and written inside the caller's transaction. */

/** The dismissals that still hold. */
export async function readDismissals(
  database: Database,
  since: Temporal.Instant,
): Promise<Dismissal[]> {
  let rows = await database.findMany(rosterDismissals, {
    where: gt(rosterDismissals.dismissed_at, stamp(since)),
  })
  return rows.map((row) => ({
    at: Temporal.Instant.from(row.dismissed_at),
    email: row.email,
    kind: row.contribution,
  }))
}

/** Holds from `at` on, over an older one of the same address and kind. */
export async function writeDismissals(
  transaction: Database,
  { at, email, kinds }: { at: Temporal.Instant; email: string; kinds: readonly ContributionKind[] },
): Promise<void> {
  for (let contribution of kinds) {
    await transaction.deleteMany(rosterDismissals, { where: { contribution, email } })
    await transaction.create(rosterDismissals, {
      contribution,
      dismissed_at: stamp(at),
      email,
      id: newRowId(),
    })
  }
}

/**
 * Dismisses the addresses of somebody just erased from the roster, whichever of them stands at
 * something sent lately, for every kind of contribution: they asked to be off it. An address
 * somebody else on the roster has is no proposal, and gets no row.
 */
export async function dismissErased(
  transaction: Database,
  { at, emails }: { at: Temporal.Instant; emails: readonly string[] },
): Promise<void> {
  if (emails.length === 0) return
  let contributions = await readContributions(transaction, suggestedSince(at))
  for (let email of emails) {
    if ((await transaction.count(rosterEmails, { where: { email } })) > 0) continue
    if (!contributions.some((one) => rosterEmail(one.email) === email)) continue
    await writeDismissals(transaction, { at, email, kinds: ['article', 'artworks'] })
  }
}

/** Deletes the dismissals that hold no more, and says how many there were. */
export async function deleteExpiredDismissals(
  database: Database,
  since: Temporal.Instant,
): Promise<number> {
  let { affectedRows } = await database.deleteMany(rosterDismissals, {
    where: lte(rosterDismissals.dismissed_at, stamp(since)),
  })
  return affectedRows
}
