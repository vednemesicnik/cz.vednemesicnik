import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { AccessLead } from '../access-lead/component.tsx'
import { DetailSection } from '../detail-section/component.tsx'
import { DetailSectionActions } from '../detail-section-actions/component.tsx'
import { DetailSectionHead } from '../detail-section-head/component.tsx'
import { DetailSectionTitle } from '../detail-section-title/component.tsx'
import { Link } from '../link/component.tsx'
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

const linkStyle = css({ fontSize: '14px' })

/**
 * The part _Změny Nastavení_ of an app's Settings, its last one: the latest change and the way to
 * all of them. The page leaves it out until something was changed.
 */
export function SettingsChangesSummary(handle: Handle<SettingsChangesSummaryProps>) {
  return () => {
    let { href, time, who } = handle.props

    return (
      <DetailSection>
        <DetailSectionHead>
          <DetailSectionTitle>{SETTINGS_CHANGES_TITLE}</DetailSectionTitle>
          <DetailSectionActions>
            <Link href={href} mix={linkStyle}>
              {SHOW_CHANGES_LABEL}
            </Link>
          </DetailSectionActions>
        </DetailSectionHead>
        <AccessLead>
          {`${LATEST_CHANGE_LABEL} ${time} · `}
          <PersonName {...who} />
        </AccessLead>
      </DetailSection>
    )
  }
}
