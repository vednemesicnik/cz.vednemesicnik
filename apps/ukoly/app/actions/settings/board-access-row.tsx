import type { Handle } from 'remix/component'
import { AccessGroupWho } from '@vednemesicnik/ui/public/access-group-who/component.tsx'
import { SettingsAction } from '@vednemesicnik/ui/public/settings-action/component.tsx'
import { AccessEnd } from '@vednemesicnik/ui/public/access-end/component.tsx'
import { AccessMeta } from '@vednemesicnik/ui/public/access-meta/component.tsx'
import { AccessNote } from '@vednemesicnik/ui/public/access-note/component.tsx'
import { AccessRow } from '@vednemesicnik/ui/public/access-row/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'

import type { Board } from '../../data/boards.server.ts'
import type { BoardStanding } from '../../domain/membership.ts'
import { routes } from '../../routes.ts'
import { boardLine, unknownGroupNote } from './board-words.ts'

export type BoardAccessRowProps = {
  board: Board
  /** What the membership service says of the administrator and the board's group. */
  standing: BoardStanding | undefined
  /** How many tasks the board has, whatever their state. */
  taskCount: number
}

/**
 * `20a`: one board, its name leading to it, over its group's address and what else is known of
 * it. An open one is edited and closed here; a closed one has only its tag. A group the service no
 * longer knows has its note under the row (`20d`).
 */
export function BoardAccessRow(handle: Handle<BoardAccessRowProps>) {
  return () => {
    let { board, standing, taskCount } = handle.props
    let { closedAt, groupEmail, key, name } = board
    let thing = `nástěnku ${name}`

    return (
      <AccessRow>
        <AccessGroupWho email={groupEmail} href={routes.board.href({ key })} name={name}>
          <AccessMeta>{boardLine(board, standing, taskCount)}</AccessMeta>
        </AccessGroupWho>
        <AccessEnd>
          {closedAt === null ? (
            <>
              <SettingsAction href={routes.settings.boards.edit.href({ key })} thing={thing}>
                Upravit
              </SettingsAction>
              <SettingsAction href={routes.settings.boards.askClose.href({ key })} thing={thing}>
                Zavřít
              </SettingsAction>
            </>
          ) : (
            <StatusTag tone="neutral">Zavřená</StatusTag>
          )}
        </AccessEnd>
        {standing === 'unknown-group' ? (
          <AccessNote>
            <Callout tone="warning">{unknownGroupNote(groupEmail)}</Callout>
          </AccessNote>
        ) : null}
      </AccessRow>
    )
  }
}
