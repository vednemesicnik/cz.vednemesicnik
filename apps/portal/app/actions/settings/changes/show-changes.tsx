import type { SettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { createAction } from 'remix/router'

import type { SectionStore } from '../../../data/sections.server.ts'
import { requireAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { changesBySection } from './change-view.tsx'
import { ChangesPage } from './changes-page.tsx'

/** _Změny Nastavení_ (`20e`): every change of the sections and the administrators, newest first. */
export function createShowChangesAction({
  sections,
  settingsChanges,
}: {
  sections: SectionStore
  settingsChanges: SettingsChangeStore
}) {
  return createAction(routes.settings.changes, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let [changes, listed] = await Promise.all([settingsChanges.all(), sections.list()])
      return context.render(
        <ChangesPage person={context.auth.identity} sections={changesBySection(changes, listed)} />,
      )
    },
  })
}
