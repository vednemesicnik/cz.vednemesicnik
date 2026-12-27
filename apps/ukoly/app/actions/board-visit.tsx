import type { RequestContext } from 'remix/router'

import { membership, retryHref } from '../auth/membership.server.ts'
import type { Board, BoardStore } from '../data/boards.server.ts'
import { boardAccess, type BoardStanding } from '../domain/membership.ts'
import type { SignedInPerson } from '../middleware/auth.server.ts'
import type { AppContext } from '../router.ts'
import { UnsureBoardPage, type UnsureBoardPageProps } from './unsure-board-page.tsx'

/** A person at a board they may read. */
export type BoardVisit = {
  board: Board
  /** The person's own boards, for the panel; an administrator may read another. */
  boards: readonly Board[]
  /** Whether some board's group could not be checked, which one of the person's may be. */
  isUnsettled: boolean
  ok: true
  /** What the membership service says of the person and the board's group. */
  standing: BoardStanding
}

export function notFound(): Response {
  return new Response('Not Found', { status: 404 })
}

/**
 * The board at an address under `/boards/{key}`, for its group and for an administrator, or for its
 * group alone where the page changes something (`needs`). Anybody else gets what an unknown key
 * gets: a 404 or, while some group cannot be checked, a page that says so and names no board
 * (`10c`), with `unsaved`, the form the person sent and would lose, handed back to
 * them to be sent again.
 */
export async function visitBoard(
  context: Pick<RequestContext, 'get' | 'set' | 'url'> & Pick<AppContext, 'render'>,
  person: SignedInPerson,
  {
    boards,
    key,
    needs,
    unsaved,
  }: {
    boards: BoardStore
    key: string
    needs: 'member' | 'reader'
    unsaved?: UnsureBoardPageProps['unsaved']
  },
): Promise<BoardVisit | { ok: false; response: Response }> {
  let [board, groups] = await Promise.all([boards.findByKey(key), membership(context, person)])
  /* An administrator has no say in who changes a board: there they are asked for as anybody. */
  let access = boardAccess(groups, board, { isAdmin: needs === 'reader' && person.isAdmin })
  if (access === 'unsure') {
    return {
      ok: false,
      response: await context.render(
        <UnsureBoardPage
          boards={groups.boards}
          person={person}
          retryHref={retryHref(context.url)}
          unsaved={unsaved}
        />,
        /* Never a 5xx: the browser's runtime would keep the old page and show none of `unsaved`. */
        { status: unsaved === undefined ? 200 : 409 },
      ),
    }
  }
  if (board === null || access === 'none') return { ok: false, response: notFound() }
  return {
    board,
    boards: groups.boards,
    isUnsettled: groups.isUnsettled,
    ok: true,
    standing: groups.standings.get(board.id) ?? 'unavailable',
  }
}
