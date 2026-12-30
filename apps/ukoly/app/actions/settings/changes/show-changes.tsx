import type { SettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { createAction } from 'remix/router'

import { membership } from '../../../auth/membership.server.ts'
import type { BoardStore } from '../../../data/boards.server.ts'
import { requireAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { changesBySection } from './change-view.tsx'
import { ChangesPage } from './changes-page.tsx'

/** _Změny Nastavení_ (`20e`): every change of the boards and the administrators, newest first. */
export function createShowChangesAction({
  boards,
  settingsChanges,
}: {
  boards: BoardStore
  settingsChanges: SettingsChangeStore
}) {
  return createAction(routes.settings.changes, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let person = context.auth.identity
      let [changes, listed, groups] = await Promise.all([
        settingsChanges.all(),
        boards.list(),
        membership(context, person),
      ])
      return context.render(
        <ChangesPage
          boards={groups.boards}
          person={person}
          sections={changesBySection(changes, listed)}
        />,
      )
    },
  })
}
