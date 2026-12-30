import { itemNameAfter } from '@vednemesicnik/server-kit/settings-changes/item-name-after.ts'
import type { SettingsChange } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { SettingsChangeLine } from '@vednemesicnik/ui/public/settings-change-line/component.tsx'
import type { SettingsChangeView } from '@vednemesicnik/ui/public/settings-changes/component.tsx'
import { SettingsMemberLine } from '@vednemesicnik/ui/public/settings-member-line/component.tsx'
import type { RemixNode } from 'remix/component'

import type { Section } from '../../../data/sections.server.ts'
import {
  type RecordedField,
  recordedField,
  sectionNameField,
} from '../../../domain/settings-fields.ts'
import { historyTime } from '../../../domain/time.ts'
import { SECTIONS_TITLE } from '../section-words.ts'
import { SectionOrderLine } from './section-order-line.tsx'

type Values = Pick<SettingsChange, 'newValue' | 'oldValue'>

/** A section's name stands under it from its adding to its removal, so the ends of it are the section's. */
function sectionNameLine({ newValue, oldValue }: Values): RemixNode {
  if (oldValue === null) return `Přidána sekce ${newValue}`
  if (newValue === null) return `Odebrána sekce ${oldValue}`
  return (
    <SettingsChangeLine
      field={{ gender: 'masculine', noun: 'název sekce' }}
      newValue={newValue}
      oldValue={oldValue}
    />
  )
}

/** Two names around an arrow read as a section renamed, so the sentence says that one was picked. */
function keeperSectionLine({ newValue, oldValue }: Values): string {
  let picked = 'podle jejíž skupiny Portál pozná členy spolku'
  if (oldValue === null) return `Vybrána sekce, ${picked}: ${newValue}`
  return `Vybrána jiná sekce, ${picked}: ${oldValue} → ${newValue}`
}

function lineOf(
  recorded: RecordedField,
  { at, newValue, oldValue }: SettingsChange,
  changes: readonly SettingsChange[],
  sections: readonly Section[],
): RemixNode {
  let values = { newValue, oldValue }
  switch (recorded.kind) {
    case 'administrator':
      return <SettingsMemberLine member={{ gender: 'masculine', noun: 'správce' }} {...values} />
    case 'keeper-section':
      return keeperSectionLine(values)
    case 'section-group': {
      let { sectionId } = recorded
      let name = sections.find(({ id }) => id === sectionId)?.name
      let calledThen = itemNameAfter({ name, nameField: sectionNameField(sectionId) }, at, changes)
      let noun = `skupina sekce ${calledThen}`
      return (
        <SettingsChangeLine field={{ gender: 'feminine', isAddress: true, noun }} {...values} />
      )
    }
    case 'section-name':
      return sectionNameLine(values)
    case 'section-order':
      // A move writes both orders.
      return <SectionOrderLine newValue={newValue!} oldValue={oldValue!} />
  }
}

/**
 * The changes under the sections of Settings, each in its words and in the order given.
 *
 * @param changes Newest first.
 */
export function changesBySection(
  changes: readonly SettingsChange[],
  sections: readonly Section[],
): { changes: SettingsChangeView[]; title: string }[] {
  let ofSections: SettingsChangeView[] = []
  let ofAdministrators: SettingsChangeView[] = []
  for (let change of changes) {
    let recorded = recordedField(change.field)
    if (recorded === null) continue
    let group = recorded.kind === 'administrator' ? ofAdministrators : ofSections
    let line = lineOf(recorded, change, changes, sections)
    group.push({ id: change.id, line, time: historyTime(change.at), who: change.by })
  }
  return [
    { changes: ofSections, title: SECTIONS_TITLE },
    { changes: ofAdministrators, title: 'Správci' },
  ]
}
