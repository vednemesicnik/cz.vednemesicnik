import type { Handle, RemixNode } from 'remix/component'

import { BlockFoot } from '../block-foot/component.tsx'
import { DetailSection } from '../detail-section/component.tsx'
import { DetailSectionTitle } from '../detail-section-title/component.tsx'
import { History } from '../history/component.tsx'
import { HistoryItem, type HistoryItemProps } from '../history-item/component.tsx'
import { PageTitle } from '../page-title/component.tsx'
import { ParentLink } from '../parent-link/component.tsx'
import type { PersonNameProps } from '../person-name/component.tsx'
import { Settings } from '../settings/component.tsx'
import {
  CHANGES_FOOT,
  NO_CHANGES_TEXT,
  SETTINGS_CHANGES_TITLE,
} from '../settings-changes-labels.ts'
import { AccessLead } from '../access-lead/component.tsx'

export type SettingsChangeView = {
  /** A second line under the change, for what happened to it later outside the app. */
  detail?: HistoryItemProps['detail']
  id: string
  /**
   * What the change did: `SettingsChangeLine`, `SettingsMemberLine`, `SettingsAccountLine` or a
   * sentence of the app's.
   */
  line: RemixNode
  /** What stood there before, where the line only names it. */
  more?: HistoryItemProps['more']
  /** As the page words it: _12. 12. 2026, 10:05_. */
  time: string
  who: PersonNameProps
}

export type SettingsChangesProps = {
  /** The sections of the app's Settings, in its order and under its headings, newest change first. */
  sections: readonly { changes: readonly SettingsChangeView[]; title: string }[]
  settingsHref: string
}

/**
 * The page _Změny Nastavení_ of an app, `/settings/changes`: who changed what, when, and from what
 * to what, under the headings of its Settings. A section nothing was changed in is left out.
 */
export function SettingsChanges(handle: Handle<SettingsChangesProps>) {
  return () => {
    let { sections, settingsHref } = handle.props
    let changed = sections.filter(({ changes }) => changes.length > 0)

    return (
      <Settings>
        <ParentLink href={settingsHref}>Nastavení</ParentLink>
        <PageTitle>{SETTINGS_CHANGES_TITLE}</PageTitle>
        {changed.length === 0 ? <AccessLead>{NO_CHANGES_TEXT}</AccessLead> : null}
        {changed.map(({ changes, title }) => (
          <DetailSection key={title}>
            <DetailSectionTitle>{title}</DetailSectionTitle>
            <History>
              {changes.map(({ detail, id, line, more, time, who }) => (
                <HistoryItem key={id} detail={detail} more={more} time={time} who={who}>
                  {line}
                </HistoryItem>
              ))}
            </History>
          </DetailSection>
        ))}
        {changed.length === 0 ? null : <BlockFoot>{CHANGES_FOOT}</BlockFoot>}
      </Settings>
    )
  }
}
