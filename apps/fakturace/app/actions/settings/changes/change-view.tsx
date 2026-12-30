import type { PersonName as Name } from '@vednemesicnik/server-kit/person-names.server.ts'
import type { SettingsChange } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { PersonName } from '@vednemesicnik/ui/public/person-name/component.tsx'
import { SettingsAccountLine } from '@vednemesicnik/ui/public/settings-account-line/component.tsx'
import {
  SettingsChangeLine,
  type SettingsField,
} from '@vednemesicnik/ui/public/settings-change-line/component.tsx'
import type { SettingsChangeView } from '@vednemesicnik/ui/public/settings-changes/component.tsx'
import { FORMER_TEXT_LABEL } from '@vednemesicnik/ui/public/settings-changes-labels.ts'
import {
  type SettingsMember,
  SettingsMemberLine,
} from '@vednemesicnik/ui/public/settings-member-line/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { RemixNode } from 'remix/component'

import { formatDateTime, pragueTimeOf } from '../../../domain/dates.ts'
import {
  ACCOUNT_FIELD,
  recordedUnits,
  type SettingsFieldName,
} from '../../../domain/settings-fields.ts'
import { days } from '../../../ui/public/plurals.ts'
import { unitsChange } from './units-change.ts'

/** What to call the person of an address a change names. */
type NameOf = (email: string) => Name

/** What a change says, and what stood there before where the sentence only names it. */
type Wording = Pick<SettingsChangeView, 'line' | 'more'>

type Word = (change: Pick<SettingsChange, 'newValue' | 'oldValue'>, nameOf: NameOf) => Wording

/** A field with its values in the sentence, worded by `shown` where they are not kept as read. */
function value(field: SettingsField, shown: (value: string) => string = (kept) => kept): Word {
  let worded = (kept: string | null) => (kept === null ? null : shown(kept))
  return ({ newValue, oldValue }) => ({
    line: (
      <SettingsChangeLine field={field} newValue={worded(newValue)} oldValue={worded(oldValue)} />
    ),
  })
}

function longText(field: SettingsField): Word {
  return ({ newValue, oldValue }) => ({
    line: (
      <SettingsChangeLine
        field={{ ...field, isLongText: true }}
        newValue={newValue}
        oldValue={oldValue}
      />
    ),
    more: oldValue === null ? undefined : { summary: FORMER_TEXT_LABEL, text: oldValue },
  })
}

function member(kind: SettingsMember): Word {
  return ({ newValue, oldValue }) => ({
    line: <SettingsMemberLine member={kind} newValue={newValue} oldValue={oldValue} />,
  })
}

const signer: Word = ({ newValue, oldValue }, nameOf) => {
  let named = (email: string | null): RemixNode =>
    email === null ? 'nikdo' : <PersonName {...nameOf(email)} />
  return {
    line: (
      <>
        {tied`Změněno, kdo za spolek podepisuje: `}
        {named(oldValue)}
        {' → '}
        {named(newValue)}
      </>
    ),
  }
}

/** Whose signature an administrator took off; it is never recorded as added. */
const signature: Word = ({ oldValue }, nameOf) => ({
  line: (
    <>
      {'Odebrán podpis: '}
      <PersonName {...nameOf(oldValue ?? '')} />
    </>
  ),
})

const units: Word = ({ newValue, oldValue }) => {
  let former = recordedUnits(oldValue)
  return {
    line: unitsChange(former, recordedUnits(newValue)),
    more: { summary: 'Předchozí seznam', text: former.join(', ') },
  }
}

/** The app's account is only ever recorded as connected. */
const account: Word = ({ newValue }) => ({
  line: <SettingsAccountLine email={newValue ?? ''} />,
})

/** By fours, as a bank writes it, so that a narrow line breaks between them. */
function groupedIban(iban: string): string {
  return iban.replace(/(.{4})(?=.)/g, '$1 ')
}

/** The sections of Settings in their order, and how a change of each field in them is worded. */
const SECTIONS: readonly { fields: Partial<Record<SettingsFieldName, Word>>; title: string }[] = [
  {
    fields: {
      'access-group': member({ gender: 'feminine', noun: 'skupina' }),
      administrator: member({ gender: 'masculine', noun: 'správce' }),
    },
    title: 'Přístup',
  },
  {
    fields: {
      name: value({ gender: 'masculine', noun: 'název' }),
      address: value({ gender: 'feminine', noun: 'adresa' }),
      ico: value({ gender: 'neuter', noun: 'IČO' }),
      web: value({ gender: 'masculine', noun: 'web' }),
      email: value({ gender: 'masculine', isAddress: true, noun: 'e‑mail' }),
      registration: value({ gender: 'masculine', noun: 'zápis ve spolkovém rejstříku' }),
      'vat-note': longText({ gender: 'feminine', noun: 'poznámka k DPH' }),
    },
    title: 'Údaje spolku',
  },
  { fields: { signer, signature }, title: 'Podpisy' },
  {
    fields: {
      'account-number': value({ gender: 'masculine', noun: 'bankovní účet' }),
      iban: value({ gender: 'masculine', noun: 'IBAN' }, groupedIban),
      'due-days': value({ gender: 'feminine', noun: 'splatnost' }, (count) => days(Number(count))),
      'invoice-footer': longText({ gender: 'masculine', noun: 'text v patičce faktury' }),
      'payment-qr': value({ gender: 'feminine', noun: 'QR platba na faktuře' }, (kept) =>
        kept === 'yes' ? 'Ano' : 'Ne',
      ),
    },
    title: 'Vystavování faktur',
  },
  {
    fields: {
      'invoice-email': longText({ gender: 'masculine', noun: 'text e‑mailu s fakturou' }),
      'reminder-email': longText({ gender: 'masculine', noun: 'text upomínky' }),
    },
    title: 'E‑maily',
  },
  { fields: { units }, title: 'Měrné jednotky' },
  { fields: { [ACCOUNT_FIELD]: account }, title: 'Účty Fakturace' },
]

/** When a change was made, as the page and Settings word it: _12. 12. 2026, 10:05_. */
export function changeTime(at: Temporal.Instant): string {
  return formatDateTime(pragueTimeOf(at.toString()))
}

/** The changes under the sections of Settings, each in its words and in the order given. */
export function changesBySection(
  changes: readonly SettingsChange[],
  nameOf: NameOf,
): { changes: SettingsChangeView[]; title: string }[] {
  return SECTIONS.map(({ fields, title }) => ({
    changes: changes.flatMap(({ at, by, field, id, newValue, oldValue }) => {
      let word = fields[field as SettingsFieldName]
      if (word === undefined) return []
      return [{ ...word({ newValue, oldValue }, nameOf), id, time: changeTime(at), who: by }]
    }),
    title,
  }))
}
