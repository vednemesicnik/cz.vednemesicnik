import type { SettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { createAction } from 'remix/router'

import { requireAdministrator } from '../../../middleware/administrator.server.ts'
import { Repository } from '../../../middleware/repository.server.ts'
import { routes } from '../../../routes.ts'
import { ChangesPage } from './changes-page.tsx'

/** _Změny Nastavení_ (`9o`): who changed what, and when. */
export function createShowChangesAction(settingsChanges: Pick<SettingsChangeStore, 'all'>) {
  return createAction(routes.settings.changes, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let changes = await settingsChanges.all()
      let nameOf = await context.get(Repository).getPersonNamesByEmail()
      return context.render(
        <ChangesPage changes={changes} editor={context.auth.identity} nameOf={nameOf} />,
      )
    },
  })
}
