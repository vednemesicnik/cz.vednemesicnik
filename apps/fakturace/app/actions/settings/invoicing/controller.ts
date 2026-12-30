import { INVOICING } from '../../../domain/setting.ts'
import { routes } from '../../../routes.ts'
import type { RenderSettings } from '../render-settings.tsx'
import { createValuesController } from '../values/values-controller.ts'

/** The dialogs of _Vystavování faktur_ (`9a`). */
export default function createInvoicingController(renderSettings: RenderSettings) {
  return createValuesController(routes.settings.invoicing, INVOICING, renderSettings)
}
