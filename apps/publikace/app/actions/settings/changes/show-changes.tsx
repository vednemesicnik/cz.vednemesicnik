import type { SettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'

import { routes } from '../../../routes.ts'
import { editorAction } from '../../issues/editor-action.ts'
import { driveView } from '../../issues/render.tsx'
import { administratorsOnly } from '../../newsroom/page-context.ts'
import { changesBySection } from './change-view.tsx'
import { ChangesPage } from './changes-page.tsx'

/** _Změny Nastavení_: every change of Settings, newest first, for an administrator. */
export function createShowChangesAction(settingsChanges: SettingsChangeStore) {
  return editorAction(routes.settings.changes, async (context) => {
    let editor = context.auth.identity
    if (!editor.isAdmin) return administratorsOnly()

    let [changes, driveAccount] = await Promise.all([settingsChanges.all(), driveView(context)])
    return context.render(
      <ChangesPage
        driveAccount={driveAccount}
        person={editor}
        sections={changesBySection(changes)}
      />,
    )
  })
}
