import type { SettingsChange } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { SettingsChangeLine } from '@vednemesicnik/ui/public/settings-change-line/component.tsx'
import type { SettingsChangeView } from '@vednemesicnik/ui/public/settings-changes/component.tsx'
import { SettingsMemberLine } from '@vednemesicnik/ui/public/settings-member-line/component.tsx'
import type { RemixNode } from 'remix/component'

import type { Board } from '../../../data/boards.server.ts'
import { type RecordedField, recordedField } from '../../../domain/settings-fields.ts'
import { historyTime } from '../../../domain/time.ts'

type Values = Pick<SettingsChange, 'newValue' | 'oldValue'>

type BoardNames = ReadonlyMap<string, string>

/**
 * What each board of the record is called, by its ID: its name today, and of a deleted one the name
 * it was closed under, which is the last the record has.
 */
function boardNames(changes: readonly SettingsChange[], boards: readonly Board[]): BoardNames {
  let names = new Map<string, string>()
  for (let { field, newValue, oldValue } of changes.toReversed()) {
    let recorded = recordedField(field)
    let name = newValue ?? oldValue
    if (recorded?.kind === 'board-name' && name !== null) names.set(recorded.boardId, name)
  }
  for (let { id, name } of boards) names.set(id, name)
  return names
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

function lineOf(recorded: RecordedField, values: Values, names: BoardNames): RemixNode {
  switch (recorded.kind) {
    case 'administrator':
      return <SettingsMemberLine member={{ gender: 'masculine', noun: 'správce' }} {...values} />
    case 'board-name':
      return boardNameLine(values)
    case 'board-group': {
      let noun = `skupina nástěnky ${names.get(recorded.boardId) ?? ''}`
      return (
        <SettingsChangeLine field={{ gender: 'feminine', isAddress: true, noun }} {...values} />
      )
    }
  }
}

/** The changes under the sections of Settings, each in its words and in the order given. */
export function changesBySection(
  changes: readonly SettingsChange[],
  boards: readonly Board[],
): { changes: SettingsChangeView[]; title: string }[] {
  let names = boardNames(changes, boards)
  let ofBoards: SettingsChangeView[] = []
  let ofAdministrators: SettingsChangeView[] = []
  for (let { at, by, field, id, newValue, oldValue } of changes) {
    let recorded = recordedField(field)
    if (recorded === null) continue
    let section = recorded.kind === 'administrator' ? ofAdministrators : ofBoards
    let line = lineOf(recorded, { newValue, oldValue }, names)
    section.push({ id, line, time: historyTime(at), who: by })
  }
  return [
    { changes: ofBoards, title: 'Nástěnky' },
    { changes: ofAdministrators, title: 'Správci' },
  ]
}
