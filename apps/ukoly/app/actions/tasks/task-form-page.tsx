import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'

import type { Board } from '../../data/boards.server.ts'
import type { SignedInPerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { Document } from '../document.tsx'

export type TaskFormPageProps = {
  board: Board
  /** The person's own boards, for the panel. */
  boards: readonly Board[]
  children?: RemixNode
  /** The page one level up. */
  parent: { href: string; name: string }
  person: SignedInPerson
  title: string
}

/** `.ed` of `navrh.css`: the form at the design system's form measure. */
const columnStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '24px',
  maxInlineSize: 'var(--editor-main-width)',
  width: '100%',
})

/** The page a task's form stands on alone (`15a`, `15c`), under the way back. */
export function TaskFormPage(handle: Handle<TaskFormPageProps>) {
  return () => {
    let { board, boards, children, parent, person, title } = handle.props
    return (
      <Document title={title}>
        <Layout
          activePath={routes.board.href({ key: board.key })}
          boards={boards}
          person={person}
          title={board.name}
        >
          <div mix={columnStyle}>
            <ParentLink href={parent.href}>{parent.name}</ParentLink>
            <PageTitle>{title}</PageTitle>
            {children}
          </div>
        </Layout>
      </Document>
    )
  }
}
