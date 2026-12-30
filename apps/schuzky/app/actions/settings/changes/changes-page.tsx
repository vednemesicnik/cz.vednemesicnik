import {
  SettingsChanges,
  type SettingsChangesProps,
} from '@vednemesicnik/ui/public/settings-changes/component.tsx'
import { SETTINGS_CHANGES_TITLE } from '@vednemesicnik/ui/public/settings-changes-labels.ts'
import type { Handle } from 'remix/component'

import type { SignedInUser } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { Document } from '../../document.tsx'

export type ChangesPageProps = {
  sections: SettingsChangesProps['sections']
  user: SignedInUser
}

/** `16k`: who changed what in Settings, when, and from what to what. */
export function ChangesPage(handle: Handle<ChangesPageProps>) {
  return () => {
    let { sections, user } = handle.props

    return (
      <Document title={SETTINGS_CHANGES_TITLE}>
        <Layout active="settings" title={SETTINGS_CHANGES_TITLE} user={user}>
          <SettingsChanges sections={sections} settingsHref={routes.settings.index.href()} />
        </Layout>
      </Document>
    )
  }
}
