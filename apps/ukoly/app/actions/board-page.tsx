import type { Handle } from 'remix/component'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { ListHeader } from '@vednemesicnik/ui/public/list-header/component.tsx'
import { ListHeaderAction } from '@vednemesicnik/ui/public/list-header-action/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'

import type { Board } from '../data/boards.server.ts'
import type { SignedInPerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { Layout } from '../ui/layout/component.tsx'
import { Document } from './document.tsx'

export type BoardPageProps = {
  board: Board
  /** The person's own boards, for the panel; an administrator may read another. */
  boards: readonly Board[]
  /** Whether the person may add a task: a member of an open board. */
  canAdd: boolean
  person: SignedInPerson
  toast?: PageToast
}

/** A board's page: its name and the way to a new task, until the board itself (#1847). */
export function BoardPage(handle: Handle<BoardPageProps>) {
  return () => {
    let { board, boards, canAdd, person, toast } = handle.props
    return (
      <Document title={board.name}>
        <Layout
          activePath={routes.board.href({ key: board.key })}
          boards={boards}
          person={person}
          title={board.name}
          toast={toast}
        >
          <ListHeader>
            <PageTitle>{board.name}</PageTitle>
            {canAdd ? (
              <ListHeaderAction>
                <ButtonLink href={routes.tasks.add.href({ key: board.key })}>
                  Přidat úkol
                </ButtonLink>
              </ListHeaderAction>
            ) : null}
          </ListHeader>
        </Layout>
      </Document>
    )
  }
}
