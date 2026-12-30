import type { SettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { createController } from 'remix/router'

import type { SectionStore } from '../../data/sections.server.ts'
import { requireAdministrator } from '../../middleware/auth.server.ts'
import { ORDER_SECTIONS, routes } from '../../routes.ts'
import { createShowChangesAction } from './changes/show-changes.tsx'
import type { RenderSettings } from './render-settings.tsx'

/**
 * Nastavení (`20a`) and its changes (`20e`), an administrator's only; anybody else gets 404. With
 * `?order=sections` it is the sections' order mode. The sections and the administrators have
 * controllers of their own.
 */
export default function createSettingsController({
  renderSettings,
  sections,
  settingsChanges,
}: {
  renderSettings: RenderSettings
  sections: SectionStore
  settingsChanges: SettingsChangeStore
}) {
  return createController(routes.settings, {
    actions: {
      index: {
        middleware: [requireAdministrator()],
        handler: (context) =>
          renderSettings(context, context.auth.identity, {
            isOrdering: context.url.searchParams.get('order') === ORDER_SECTIONS,
          }),
      },
      changes: createShowChangesAction({ sections, settingsChanges }),
    },
  })
}
