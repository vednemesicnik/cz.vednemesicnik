import { createController } from 'remix/router'

import { requireAdministrator } from '../../middleware/auth.server.ts'
import { ORDER_SECTIONS, routes } from '../../routes.ts'
import type { RenderSettings } from './render-settings.tsx'

/**
 * Nastavení (`20a`), an administrator's only; anybody else gets 404. With `?order=sections` it is
 * the sections' order mode. The sections and the administrators have controllers of their own.
 */
export default function createSettingsController({
  renderSettings,
}: {
  renderSettings: RenderSettings
}) {
  return createController(routes.settings, {
    middleware: [requireAdministrator()],
    actions: {
      index: (context) =>
        renderSettings(context, context.auth.identity, {
          isOrdering: context.url.searchParams.get('order') === ORDER_SECTIONS,
        }),
    },
  })
}
