import type { SettingsChange } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { SettingsChangeLine } from '@vednemesicnik/ui/public/settings-change-line/component.tsx'
import type { SettingsChangeView } from '@vednemesicnik/ui/public/settings-changes/component.tsx'
import { SettingsMemberLine } from '@vednemesicnik/ui/public/settings-member-line/component.tsx'
import type { RemixNode } from 'remix/component'

import type { Board } from '../../../data/boards.server.ts'
import {
  boardNameField,
  type RecordedField,
  recordedField,
} from '../../../domain/settings-fields.ts'
import { historyTime } from '../../../domain/time.ts'

type Values = Pick<SettingsChange, 'newValue' | 'oldValue'>

/**
 * What a board was called once the save made at `at` was done, so that the two rows of its adding
 * still go together after it is renamed. A later change of its name says what it was before that
 * change, and so does its closing, without which no board is ever deleted.
 *
 * @param changes Newest first.
 */
function boardNameAfter(
  boardId: string,
  at: Temporal.Instant,
  changes: readonly SettingsChange[],
  boards: readonly Board[],
): string {
  let field = boardNameField(boardId)
  let next = changes.findLast(
    (change) => change.field === field && Temporal.Instant.compare(change.at, at) > 0,
  )
  return next?.oldValue ?? boards.find(({ id }) => id === boardId)?.name ?? ''
}

/** A board's name stands under it from its adding to its closing, so the ends of it are the board's. */
function boardNameLine({ newValue, oldValue }: Values): RemixNode {
  if (oldValue === null) return `Přidána nástěnka ${newValue}`
  if (newValue === null) return `Zavřena nástěnka ${oldValue}`
  return (
    <SettingsChangeLine
      field={{ gender: 'masculine', noun: 'název nástěnky' }}
      newValue={newValue}
      oldValue={oldValue}
    />
  )
}

function lineOf(
  recorded: RecordedField,
  { at, newValue, oldValue }: SettingsChange,
  changes: readonly SettingsChange[],
  boards: readonly Board[],
): RemixNode {
  let values = { newValue, oldValue }
  switch (recorded.kind) {
    case 'administrator':
      return <SettingsMemberLine member={{ gender: 'masculine', noun: 'správce' }} {...values} />
    case 'board-name':
      return boardNameLine(values)
    case 'board-group': {
      let noun = `skupina nástěnky ${boardNameAfter(recorded.boardId, at, changes, boards)}`
      return (
        <SettingsChangeLine field={{ gender: 'feminine', isAddress: true, noun }} {...values} />
      )
    }
  }
}

/**
 * The changes under the sections of Settings, each in its words and in the order given.
 *
 * @param changes Newest first.
 */
export function changesBySection(
  changes: readonly SettingsChange[],
  boards: readonly Board[],
): { changes: SettingsChangeView[]; title: string }[] {
  let ofBoards: SettingsChangeView[] = []
  let ofAdministrators: SettingsChangeView[] = []
  for (let change of changes) {
    let recorded = recordedField(change.field)
    if (recorded === null) continue
    let section = recorded.kind === 'administrator' ? ofAdministrators : ofBoards
    let line = lineOf(recorded, change, changes, boards)
    section.push({ id: change.id, line, time: historyTime(change.at), who: change.by })
  }
  return [
    { changes: ofBoards, title: 'Nástěnky' },
    { changes: ofAdministrators, title: 'Správci' },
  ]
}
