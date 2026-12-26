import type { MembershipAnswer } from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'

import type { Board } from '../data/boards.server.ts'

/** What the membership service says of a person and a board's group. */
export type BoardStanding = MembershipAnswer['status']

/**
 * What a person's groups open, from the service's answer for each board's group
 * (`security.md` § Who sees which board). Fail-closed: only _member_ makes a person a member, and a group
 * the service does not know opens nothing, for that board alone.
 */
export type Membership = {
  /** The boards the person is a member of, in the boards' order, the closed ones last. */
  boards: Board[]
  /** Whether some board's group could not be checked now (`10c`): not "in no group". */
  isUnsettled: boolean
  /** The answer for each board, by its `id`. */
  standings: ReadonlyMap<string, BoardStanding>
}

/** The membership read off one answer per board, the answers in the boards' order. */
export function membershipOf(
  boards: readonly Board[],
  answers: readonly MembershipAnswer[],
): Membership {
  let standings = new Map(
    boards.map(({ id }, index) => [id, answers[index]?.status ?? 'unavailable']),
  )
  return {
    boards: boards.filter(({ id }) => standings.get(id) === 'member'),
    isUnsettled: [...standings.values()].includes('unavailable'),
    standings,
  }
}

/** What a person gets at a board's address. */
export type BoardAccess = 'none' | 'open' | 'unsure'

/**
 * Whether the person may read the board: its members, and every administrator. A group that could
 * not be checked is said to be so rather than taken for a no.
 */
export function boardAccess(
  membership: Membership,
  board: Board,
  person: { isAdmin: boolean },
): BoardAccess {
  let standing = membership.standings.get(board.id)
  if (standing === 'member' || person.isAdmin) return 'open'
  return standing === 'unavailable' ? 'unsure' : 'none'
}
