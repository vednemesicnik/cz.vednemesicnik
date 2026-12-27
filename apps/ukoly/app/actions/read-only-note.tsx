import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'

import { retryHref } from '../auth/membership.server.ts'
import type { Board } from '../data/boards.server.ts'
import type { BoardStanding } from '../domain/membership.ts'
import { MembershipUnsure } from '../ui/membership-unsure/component.tsx'
import { unknownGroupNote } from './settings/board-words.ts'
import { closedBoardNote } from './tasks/task-words.ts'

export type ReadOnlyNoteProps = {
  board: Board
  /** What an administrator may do on a board whose group they are not in, on this page. */
  notInGroup: string
  /** What the membership service says of the person and the board's group. */
  standing: BoardStanding
}

/**
 * Why the person only reads this board's tasks, or nothing where they are a member of an open one
 * (`11e`, `13e`). That the board is closed comes first, since it holds for everybody. Anybody but a member
 * who gets here is an administrator, so the note about a group the service does not know speaks to
 * who can have it mended (`20d`).
 */
export function ReadOnlyNote(handle: Handle<ReadOnlyNoteProps>) {
  return () => {
    let { board, notInGroup, standing } = handle.props
    if (board.closedAt !== null) {
      return <Callout tone="info">{closedBoardNote(board.closedAt)}</Callout>
    }
    switch (standing) {
      case 'member':
        return null
      case 'not-member':
        return <Callout tone="info">{notInGroup}</Callout>
      case 'unavailable':
        return <MembershipUnsure about="board" retryHref={retryHref(getContext().url.pathname)} />
      case 'unknown-group':
        return <Callout tone="warning">{unknownGroupNote(board.groupEmail)}</Callout>
    }
  }
}
