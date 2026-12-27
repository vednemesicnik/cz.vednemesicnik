import type { BoardStanding } from './membership.ts'

/**
 * Whether the chosen solvers can be taken off a task (`14c`), from what the membership service said
 * of each. Everybody or nobody: a single one still in the group stops it, and so does a single one
 * the service does not know about, which is told first, since the names would not be all.
 */
export type RemovalCheck =
  | { memberIds: string[]; ok: false; reason: 'members' }
  | { ok: false; reason: 'nobody' | 'unknown' }
  | { ok: true }

/** @param standings By the `id` of each person chosen, in the order of the list. */
export function checkRemoval(standings: ReadonlyMap<string, BoardStanding>): RemovalCheck {
  if (standings.size === 0) return { ok: false, reason: 'nobody' }
  let answers = [...standings]
  if (answers.some(([, standing]) => standing !== 'member' && standing !== 'not-member')) {
    return { ok: false, reason: 'unknown' }
  }
  let memberIds = answers.filter(([, standing]) => standing === 'member').map(([id]) => id)
  return memberIds.length === 0 ? { ok: true } : { memberIds, ok: false, reason: 'members' }
}

/** Whom a person can take off: every solver but themself, who lets the task go instead. */
export function removableSolvers<Solver extends { id: string }>(
  solvers: readonly Solver[],
  personId: string,
): Solver[] {
  return solvers.filter(({ id }) => id !== personId)
}
