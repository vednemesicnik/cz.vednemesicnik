import type { Handle } from 'remix/component'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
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
  person: SignedInPerson
  toast?: PageToast
}

/** A board's page: a placeholder with the board's name, until the board itself (#1847). */
export function BoardPage(handle: Handle<BoardPageProps>) {
  return () => {
    let { board, boards, person, toast } = handle.props
    return (
      <Document title={board.name}>
        <Layout
          activePath={routes.board.href({ key: board.key })}
          boards={boards}
          person={person}
          title={board.name}
          toast={toast}
        >
          <PageTitle>{board.name}</PageTitle>
        </Layout>
      </Document>
    )
  }
}
