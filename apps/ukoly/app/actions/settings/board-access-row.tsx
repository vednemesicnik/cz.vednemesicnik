import type { Handle } from 'remix/component'
import { AccessEnd } from '@vednemesicnik/ui/public/access-end/component.tsx'
import { AccessGroupIcon } from '@vednemesicnik/ui/public/access-group-icon/component.tsx'
import { AccessMeta } from '@vednemesicnik/ui/public/access-meta/component.tsx'
import { AccessName } from '@vednemesicnik/ui/public/access-name/component.tsx'
import { AccessNote } from '@vednemesicnik/ui/public/access-note/component.tsx'
import { AccessRow } from '@vednemesicnik/ui/public/access-row/component.tsx'
import { AccessText } from '@vednemesicnik/ui/public/access-text/component.tsx'
import { AccessWho } from '@vednemesicnik/ui/public/access-who/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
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

    return (
      <AccessRow>
        <AccessWho>
          <AccessGroupIcon />
          <AccessText>
            <AccessName href={routes.board.href({ key })}>{name}</AccessName>
            <AccessMeta>
              <EmailAddress email={groupEmail} />
            </AccessMeta>
            <AccessMeta>{boardLine(board, standing, taskCount)}</AccessMeta>
          </AccessText>
        </AccessWho>
        <AccessEnd>
          {closedAt === null ? (
            <>
              {/* Whole pages: the dialog's `autofocus` only takes effect when a document loads. */}
              <ButtonLink
                data-rmx-document
                href={routes.settings.boards.edit.href({ key })}
                size="sm"
                variant="ghost"
              >
                Upravit
              </ButtonLink>
              <ButtonLink
                data-rmx-document
                href={routes.settings.boards.askClose.href({ key })}
                size="sm"
                variant="ghost"
              >
                Zavřít
              </ButtonLink>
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
