import { ORGANIZATION } from '../../../domain/setting.ts'
import { routes } from '../../../routes.ts'
import type { RenderSettings } from '../render-settings.tsx'
import { createValuesController } from '../values/values-controller.ts'

/** The dialogs of _Údaje spolku_ (`9a`). */
export default function createOrganizationController(renderSettings: RenderSettings) {
  return createValuesController(routes.settings.organization, ORGANIZATION, renderSettings)
}
