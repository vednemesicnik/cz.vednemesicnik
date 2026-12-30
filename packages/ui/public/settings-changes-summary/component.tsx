import type { Handle } from 'remix/component'

import { LinkedSection } from '../linked-section/component.tsx'
import { PersonName, type PersonNameProps } from '../person-name/component.tsx'
import {
  LATEST_CHANGE_LABEL,
  SETTINGS_CHANGES_TITLE,
  SHOW_CHANGES_LABEL,
} from '../settings-changes-labels.ts'

export type SettingsChangesSummaryProps = {
  /** Where _Změny Nastavení_ is. */
  href: string
  /** When the latest change was made, as the page words it: _12. 12. 2026, 10:05_. */
  time: string
  who: PersonNameProps
}

/**
 * The part _Změny Nastavení_ of an app's Settings, its last one: the latest change and the way to
 * all of them. The page leaves it out until something was changed.
 */
export function SettingsChangesSummary(handle: Handle<SettingsChangesSummaryProps>) {
  return () => {
    let { href, time, who } = handle.props

    return (
      <LinkedSection href={href} linkLabel={SHOW_CHANGES_LABEL} title={SETTINGS_CHANGES_TITLE}>
        {`${LATEST_CHANGE_LABEL} ${time} · `}
        <PersonName {...who} />
      </LinkedSection>
    )
  }
}
