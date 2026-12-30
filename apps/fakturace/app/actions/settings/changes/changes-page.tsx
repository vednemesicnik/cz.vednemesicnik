import type { PersonName } from '@vednemesicnik/server-kit/person-names.server.ts'
import type { SettingsChange } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { SettingsChanges } from '@vednemesicnik/ui/public/settings-changes/component.tsx'
import { SETTINGS_CHANGES_TITLE } from '@vednemesicnik/ui/public/settings-changes-labels.ts'
import type { Handle } from 'remix/component'

import { routes } from '../../../routes.ts'
import type { LayoutEditor } from '../../../ui/layout-editor.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { changesBySection } from './change-view.tsx'

export type ChangesPageProps = {
  /** Newest first. */
  changes: readonly SettingsChange[]
  editor: LayoutEditor
  /** What to call the person of an address a change names. */
  nameOf: (email: string) => PersonName
}

/** Změny Nastavení (`9o`): who changed what in Settings, when, and from what to what. */
export function ChangesPage(handle: Handle<ChangesPageProps>) {
  return () => {
    let { changes, editor, nameOf } = handle.props

    return (
      <Layout editor={editor} hasOwnHead section="settings" title={SETTINGS_CHANGES_TITLE}>
        <SettingsChanges
          sections={changesBySection(changes, nameOf)}
          settingsHref={routes.settings.index.href()}
        />
      </Layout>
    )
  }
}
