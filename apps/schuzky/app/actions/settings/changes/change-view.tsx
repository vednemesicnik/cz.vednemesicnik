import type { SettingsChange } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { SettingsAccountLine } from '@vednemesicnik/ui/public/settings-account-line/component.tsx'
import type { SettingsChangeView } from '@vednemesicnik/ui/public/settings-changes/component.tsx'
import {
  type SettingsMember,
  SettingsMemberLine,
} from '@vednemesicnik/ui/public/settings-member-line/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { calendarHistory } from '../../../domain/calendar-history.ts'
import type { RecordedCalendar } from '../../../domain/recorded-calendar.ts'
import {
  ACCOUNT_FIELD,
  ADMINISTRATOR_FIELD,
  CALENDAR_FIELD,
  INVITABLE_GROUP_FIELD,
  ORGANISER_GROUP_FIELD,
  type SettingsFieldName,
} from '../../../domain/settings-fields.ts'
import { historyTime } from '../../../domain/time.ts'
import { CalendarLine } from './calendar-line.tsx'

/** What a change says, and the second line under it where one row alone would mislead. */
type Wording = Pick<SettingsChangeView, 'detail' | 'line'>

type Word = (change: SettingsChange) => Wording

function member(kind: SettingsMember): Word {
  return ({ newValue, oldValue }) => ({
    line: <SettingsMemberLine member={kind} newValue={newValue} oldValue={oldValue} />,
  })
}

/* The account is only ever recorded as connected. */
const account: Word = ({ newValue }) => ({ line: <SettingsAccountLine email={newValue ?? ''} /> })

function calendarWord(changes: readonly SettingsChange[], current: RecordedCalendar | null): Word {
  let history = calendarHistory(
    changes.filter(({ field }) => field === CALENDAR_FIELD),
    current,
  )
  return ({ id }) => {
    let { former, laterName, picked } = history.get(id)!
    return {
      detail:
        laterName === null
          ? undefined
          : tied`Později se tentýž kalendář v Googlu jmenoval „${laterName}“.`,
      line: <CalendarLine former={former} picked={picked} />,
    }
  }
}

/**
 * The changes under the sections of Settings, each in its words and in the order given (`16k`).
 *
 * @param changes Newest first.
 * @param calendar The association's calendar as Settings have it now.
 */
export function changesBySection(
  changes: readonly SettingsChange[],
  calendar: RecordedCalendar | null,
): { changes: SettingsChangeView[]; title: string }[] {
  let sections: { fields: Partial<Record<SettingsFieldName, Word>>; title: string }[] = [
    {
      fields: {
        [ADMINISTRATOR_FIELD]: member({ gender: 'masculine', noun: 'správce' }),
        [ORGANISER_GROUP_FIELD]: member({ gender: 'feminine', noun: 'skupina' }),
      },
      title: 'Přístup',
    },
    {
      /* One group may be on both lists, so its sentence says which. */
      fields: {
        [INVITABLE_GROUP_FIELD]: member({ gender: 'feminine', noun: 'skupina k pozvání' }),
      },
      title: 'Skupiny k pozvání',
    },
    { fields: { [CALENDAR_FIELD]: calendarWord(changes, calendar) }, title: 'Kalendář spolku' },
    { fields: { [ACCOUNT_FIELD]: account }, title: 'Účty Schůzek' },
  ]
  return sections.map(({ fields, title }) => ({
    changes: changes.flatMap((change) => {
      let word = fields[change.field as SettingsFieldName]
      if (word === undefined) return []
      return [{ ...word(change), id: change.id, time: historyTime(change.at), who: change.by }]
    }),
    title,
  }))
}
