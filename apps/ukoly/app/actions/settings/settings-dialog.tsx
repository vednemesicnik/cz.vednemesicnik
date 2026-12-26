import type { Handle } from 'remix/component'
import type { Administrator } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { AdministratorRemovalDialog } from '@vednemesicnik/ui/administrator-removal-dialog/component.tsx'

import type { Board } from '../../data/boards.server.ts'
import { routes } from '../../routes.ts'
import { BoardDialog, type BoardQuestion } from './board-dialog.tsx'
import { REMOVED_ADMINISTRATOR_KEEPS } from './board-words.ts'
import { ClosingDialog } from './closing-dialog.tsx'

/** The dialog over Settings, each at its own address. */
export type SettingsQuestion =
  | { administrator: Administrator; kind: 'administrator-removal' }
  | { board: Board; kind: 'board-closing' }
  | ({ kind: 'board' } & BoardQuestion)

export type SettingsDialogProps = {
  /** Without the `@`. */
  domain: string
  /** The app's own host, which a board's address is shown on. */
  host: string
  question: SettingsQuestion
}

/** The one dialog Settings shows: a board added or edited, one closed, an administrator removed. */
export function SettingsDialog(handle: Handle<SettingsDialogProps>) {
  return () => {
    let { domain, host, question } = handle.props

    if (question.kind === 'board') {
      return <BoardDialog domain={domain} host={host} question={question} />
    }
    if (question.kind === 'board-closing') return <ClosingDialog board={question.board} />

    let { displayName, email, id } = question.administrator
    return (
      <AdministratorRemovalDialog
        action={routes.settings.admins.remove.href({ id })}
        backHref={routes.settings.index.href()}
        displayName={displayName}
        email={email}
        whatStays={REMOVED_ADMINISTRATOR_KEEPS}
      />
    )
  }
}
