import {
  SettingsChanges,
  type SettingsChangesProps,
} from '@vednemesicnik/ui/public/settings-changes/component.tsx'
import { SETTINGS_CHANGES_TITLE } from '@vednemesicnik/ui/public/settings-changes-labels.ts'
import type { Handle } from 'remix/component'

import type { SignedInPerson } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { Document } from '../../document.tsx'

export type ChangesPageProps = {
  person: SignedInPerson
  sections: SettingsChangesProps['sections']
}

/** `20e`: who changed what in Settings, when, and from what to what. */
export function ChangesPage(handle: Handle<ChangesPageProps>) {
  return () => {
    let { person, sections } = handle.props

    return (
      <Document title={SETTINGS_CHANGES_TITLE}>
        <Layout active="settings" person={person} title="Nastavení">
          <SettingsChanges sections={sections} settingsHref={routes.settings.index.href()} />
        </Layout>
      </Document>
    )
  }
}
