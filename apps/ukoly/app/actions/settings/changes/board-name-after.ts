import type { SettingsChange } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'

import type { Board } from '../../../data/boards.server.ts'
import { boardNameField } from '../../../domain/settings-fields.ts'

/**
 * What a board was called once the save made at `at` was done, so that the two rows of its adding
 * still go together after it is renamed. A later change of its name says what it was before that
 * change, and so does its closing, without which no board is ever deleted.
 *
 * @param changes Newest first.
 */
export function boardNameAfter(
  boardId: string,
  at: Temporal.Instant,
  changes: readonly Pick<SettingsChange, 'at' | 'field' | 'oldValue'>[],
  boards: readonly Pick<Board, 'id' | 'name'>[],
): string {
  let field = boardNameField(boardId)
  let next = changes.findLast(
    (change) => change.field === field && Temporal.Instant.compare(change.at, at) > 0,
  )
  return next?.oldValue ?? boards.find(({ id }) => id === boardId)?.name ?? ''
}
