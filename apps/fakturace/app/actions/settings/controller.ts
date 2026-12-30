import type { SettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { createAction, createController } from 'remix/router'

import { requireAdministrator } from '../../middleware/administrator.server.ts'
import { routes } from '../../routes.ts'
import { createShowChangesAction } from './changes/show-changes.tsx'
import { saveEmail, showEmail } from './email/edit-email.tsx'
import type { RenderSettings } from './render-settings.tsx'
import { saveUnits, showUnits } from './units/edit-units.tsx'

/**
 * Nastavení: its page (`9a`) and the pages under it. Every action is an administrator's; the store
 * checks it again inside a change, so a role lost meanwhile is seen. What stands on the page itself,
 * its dialogs included, has controllers of its own beside this one.
 */
export default function createSettingsController({
  renderSettings,
  settingsChanges,
}: {
  renderSettings: RenderSettings
  settingsChanges: Pick<SettingsChangeStore, 'all'>
}) {
  return createController(routes.settings, {
    actions: {
      changes: createShowChangesAction(settingsChanges),
      email: showEmail,
      index: createAction(routes.settings.index, {
        middleware: [requireAdministrator()],
        handler: (context) => renderSettings(context, context.auth.identity),
      }),
      saveEmail,
      saveUnits,
      units: showUnits,
    },
  })
}
