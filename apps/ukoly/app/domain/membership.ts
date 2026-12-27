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

/** Whether the person changes what is on the board: a member of its group, while it is open. */
export function canActOn({ closedAt }: Pick<Board, 'closedAt'>, standing: BoardStanding): boolean {
  return closedAt === null && standing === 'member'
}

/** What a person gets at a board's address. */
export type BoardAccess = 'none' | 'open' | 'unsure'

/**
 * Whether the person may read the board at an address: its members, and every administrator. While
 * any group cannot be checked, everybody else gets _unsure_ at every address, whether a board has
 * it or not, so the answer never tells which keys exist.
 *
 * @param board `null` for a key no board has.
 */
export function boardAccess(
  membership: Membership,
  board: Board | null,
  person: { isAdmin: boolean },
): BoardAccess {
  if (person.isAdmin) return board === null ? 'none' : 'open'
  if (board !== null && membership.standings.get(board.id) === 'member') return 'open'
  return membership.isUnsettled ? 'unsure' : 'none'
}
