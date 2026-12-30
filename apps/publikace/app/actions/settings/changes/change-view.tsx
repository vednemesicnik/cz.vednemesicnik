import { formatDateTime } from '@vednemesicnik/server-kit/prague-time.ts'
import type { SettingsChange } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { SettingsAccountLine } from '@vednemesicnik/ui/public/settings-account-line/component.tsx'
import {
  SettingsChangeLine,
  type SettingsField,
} from '@vednemesicnik/ui/public/settings-change-line/component.tsx'
import type { SettingsChangesProps } from '@vednemesicnik/ui/public/settings-changes/component.tsx'
import {
  type SettingsMember,
  SettingsMemberLine,
} from '@vednemesicnik/ui/public/settings-member-line/component.tsx'
import type { RemixNode } from 'remix/component'

import { PROOFREADERS_TITLE } from '../../../domain/access.ts'
import {
  ACCESS_ACCOUNT_FIELD,
  ACCESS_GROUP_FIELD,
  ACCOUNT_FIELD,
  ADMINISTRATOR_FIELD,
  PROOFREADERS_FIELD,
} from '../../../domain/settings-fields.ts'

type Line = (change: Pick<SettingsChange, 'newValue' | 'oldValue'>) => RemixNode

function member(kind: SettingsMember): Line {
  return ({ newValue, oldValue }) => (
    <SettingsMemberLine member={kind} newValue={newValue} oldValue={oldValue} />
  )
}

function value(field: SettingsField): Line {
  return ({ newValue, oldValue }) => (
    <SettingsChangeLine field={field} newValue={newValue} oldValue={oldValue} />
  )
}

/** The app's account is only ever recorded as connected. */
const account: Line = ({ newValue }) => <SettingsAccountLine email={newValue ?? ''} />

/** The sections of Settings in their order, and how a change of each field in them is worded. */
const SECTIONS: readonly { fields: Record<string, Line>; title: string }[] = [
  {
    fields: {
      [ACCESS_GROUP_FIELD]: member({ gender: 'feminine', noun: 'skupina' }),
      [ACCESS_ACCOUNT_FIELD]: member({ gender: 'masculine', noun: 'účet' }),
      /* A permission, not a member of a list: _Odebrán správce_ beside the accounts would read as
         lost access (`14k`). */
      [ADMINISTRATOR_FIELD]: value({
        gender: 'neuter',
        isAddress: true,
        noun: 'oprávnění správce',
      }),
    },
    title: 'Přístup',
  },
  {
    fields: {
      [PROOFREADERS_FIELD]: value({
        gender: 'feminine',
        isAddress: true,
        noun: 'adresa korektorů',
      }),
    },
    title: PROOFREADERS_TITLE,
  },
  { fields: { [ACCOUNT_FIELD]: account }, title: 'Účty Publikace' },
]

/** When a change was made, as the page and Settings word it: _12. 12. 2026, 10:05_. */
export function changeTime(at: Temporal.Instant): string {
  return formatDateTime(at)
}

/** The changes under the sections of Settings, each in its words and in the order given. */
export function changesBySection(
  changes: readonly SettingsChange[],
): SettingsChangesProps['sections'] {
  return SECTIONS.map(({ fields, title }) => ({
    changes: changes.flatMap(({ at, by, field, id, newValue, oldValue }) => {
      let line = fields[field]
      return line === undefined
        ? []
        : [{ id, line: line({ newValue, oldValue }), time: changeTime(at), who: by }]
    }),
    title,
  }))
}
