import type { SettingsChange } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { SettingsAccountLine } from '@vednemesicnik/ui/public/settings-account-line/component.tsx'
import type { SettingsChangeView } from '@vednemesicnik/ui/public/settings-changes/component.tsx'
import {
  type SettingsMember,
  SettingsMemberLine,
} from '@vednemesicnik/ui/public/settings-member-line/component.tsx'
import type { RemixNode } from 'remix/component'

import type { SettingsFieldName } from '../../../domain/settings-fields.ts'
import { historyTime } from '../../../domain/time.ts'
import { CalendarLine } from './calendar-line.tsx'

type Word = (change: Pick<SettingsChange, 'newValue' | 'oldValue'>) => RemixNode

function member(kind: SettingsMember): Word {
  return ({ newValue, oldValue }) => (
    <SettingsMemberLine member={kind} newValue={newValue} oldValue={oldValue} />
  )
}

const group = member({ gender: 'feminine', noun: 'skupina' })

/** The sections of Settings in their order, and how a change of each field in them is worded. */
const SECTIONS: readonly { fields: Partial<Record<SettingsFieldName, Word>>; title: string }[] = [
  {
    fields: {
      administrator: member({ gender: 'masculine', noun: 'správce' }),
      'organiser-group': group,
    },
    title: 'Přístup',
  },
  { fields: { 'invitable-group': group }, title: 'Skupiny k pozvání' },
  {
    fields: {
      calendar: ({ newValue, oldValue }) => (
        <CalendarLine newValue={newValue} oldValue={oldValue} />
      ),
    },
    title: 'Kalendář spolku',
  },
  {
    /* The account is only ever recorded as connected. */
    fields: { 'app-account': ({ newValue }) => <SettingsAccountLine email={newValue ?? ''} /> },
    title: 'Účty Schůzek',
  },
]

/** The changes under the sections of Settings, each in its words and in the order given. */
export function changesBySection(
  changes: readonly SettingsChange[],
): { changes: SettingsChangeView[]; title: string }[] {
  return SECTIONS.map(({ fields, title }) => ({
    changes: changes.flatMap((change) => {
      let word = fields[change.field as SettingsFieldName]
      if (word === undefined) return []
      return [{ id: change.id, line: word(change), time: historyTime(change.at), who: change.by }]
    }),
    title,
  }))
}
