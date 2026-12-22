import type { Database } from 'remix/data-table'
import { gt, lte } from 'remix/data-table'

import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import {
  type ContributionKind,
  type Dismissal,
  rosterEmail,
  suggestedSince,
} from '../domain/suggestion-rule.ts'
import { nameKey } from '../domain/suggestions.ts'
import { stamp } from '../domain/time.ts'
import { readContributions } from './contributions.server.ts'
import { readPeople } from './roster-people.server.ts'
import { rosterDismissals } from './schema.generated.ts'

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
    reason: row.reason,
  }))
}

/** Holds from `at` on, over an older one of the same address, kind and reason. */
export async function writeDismissals(
  transaction: Database,
  {
    at,
    email,
    kinds,
    reason,
  }: { email: string; kinds: readonly ContributionKind[] } & Pick<Dismissal, 'at' | 'reason'>,
): Promise<void> {
  for (let contribution of kinds) {
    await transaction.deleteMany(rosterDismissals, { where: { contribution, email, reason } })
    await transaction.create(rosterDismissals, {
      contribution,
      dismissed_at: stamp(at),
      email,
      id: newRowId(),
      reason,
    })
  }
}

/**
 * Keeps what somebody just erased from the roster sent before from proposing them again, of every
 * kind: from an address of their record, and from another one it came from under their name. The
 * second only while nobody on the roster has the address, nor anybody else the name, whose it may
 * be. Nothing is kept of an address nothing came from lately.
 */
export async function markErased(
  transaction: Database,
  { at, emails, name }: { at: Temporal.Instant; emails: readonly string[]; name: string },
): Promise<void> {
  let people = await readPeople(transaction)
  let contributions = await readContributions(transaction, suggestedSince(at))
  let isTheirName = (other: { name: string }) => nameKey(other.name) === nameKey(name)
  let held = new Set(people.flatMap((person) => person.emails))
  let sent = new Set(contributions.map(({ email }) => rosterEmail(email)))
  let own = emails.filter((email) => sent.has(email))
  let others = people.some(isTheirName)
    ? []
    : contributions
        .filter(isTheirName)
        .map(({ email }) => rosterEmail(email))
        .filter((email) => !held.has(email))
  /* What an editor decided about an address only this person had goes with their record. */
  for (let email of emails.filter((one) => !held.has(one))) {
    await transaction.deleteMany(rosterDismissals, { where: { email } })
  }
  for (let email of new Set([...own, ...others])) {
    await writeDismissals(transaction, {
      at,
      email,
      kinds: ['article', 'artworks'],
      reason: 'erasure',
    })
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
