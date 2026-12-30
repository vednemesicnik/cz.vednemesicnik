import type { SettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { createController } from 'remix/router'

import type { BoardStore } from '../../data/boards.server.ts'
import { requireAdministrator } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { createShowChangesAction } from './changes/show-changes.tsx'
import type { RenderSettings } from './render-settings.tsx'

/**
 * Nastavení (`20a`) and its changes (`21a`), an administrator's only; anybody else gets 404. The
 * boards and the administrators have controllers of their own.
 */
export default function createSettingsController({
  boards,
  renderSettings,
  settingsChanges,
}: {
  boards: BoardStore
  renderSettings: RenderSettings
  settingsChanges: SettingsChangeStore
}) {
  return createController(routes.settings, {
    actions: {
      index: {
        middleware: [requireAdministrator()],
        handler: (context) => renderSettings(context, context.auth.identity),
      },
      changes: createShowChangesAction({ boards, settingsChanges }),
    },
  })
}
