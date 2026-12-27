import type { Handle } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { ListHeader } from '@vednemesicnik/ui/public/list-header/component.tsx'
import { ListHeaderAction } from '@vednemesicnik/ui/public/list-header-action/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { Tab } from '@vednemesicnik/ui/public/tab/component.tsx'
import { Tabs } from '@vednemesicnik/ui/public/tabs/component.tsx'

import type { Board } from '../data/boards.server.ts'
import { type BoardStanding, canActOn } from '../domain/membership.ts'
import { routes } from '../routes.ts'
import { archiveHref } from './archive-address.ts'
import { boardTabsLabel, notInBoardGroupNote } from './board-page-words.ts'
import { ReadOnlyNote } from './read-only-note.tsx'

export type BoardHeaderProps = {
  board: Board
  /** The focus stands on the heading, once what had it is gone from the page. */
  isFocused?: boolean
  /** Which of the board's two pages it stands over. */
  shows: 'archive' | 'tasks'
  /** What the membership service says of the person and the board's group. */
  standing: BoardStanding
}

/**
 * What stands over a board and over its archive alike (`11a`, `17a`): its name, the button that adds
 * a task, for who only reads it, why, and the way from one to the other.
 */
export function BoardHeader(handle: Handle<BoardHeaderProps>) {
  return () => {
    let { board, isFocused, shows, standing } = handle.props
    return (
      <>
        <ListHeader>
          <PageTitle isFocused={isFocused}>{board.name}</PageTitle>
          {canActOn(board, standing) ? (
            <ListHeaderAction>
              <ButtonLink href={routes.tasks.add.href({ key: board.key })}>Přidat úkol</ButtonLink>
            </ListHeaderAction>
          ) : null}
        </ListHeader>
        <ReadOnlyNote
          board={board}
          notInGroup={notInBoardGroupNote(board.groupEmail)}
          standing={standing}
        />
        <Tabs label={boardTabsLabel(board.name)}>
          <Tab href={routes.board.href({ key: board.key })} isCurrent={shows === 'tasks'}>
            Nástěnka
          </Tab>
          <Tab href={archiveHref(board.key)} isCurrent={shows === 'archive'}>
            Archiv
          </Tab>
        </Tabs>
      </>
    )
  }
}
