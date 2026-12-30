import { itemNameAfter } from '@vednemesicnik/server-kit/settings-changes/item-name-after.ts'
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
      let { boardId } = recorded
      let name = boards.find(({ id }) => id === boardId)?.name
      let calledThen = itemNameAfter({ name, nameField: boardNameField(boardId) }, at, changes)
      let noun = `skupina nástěnky ${calledThen}`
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
