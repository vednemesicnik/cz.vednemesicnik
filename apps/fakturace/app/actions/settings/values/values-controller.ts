import { createController } from 'remix/router'

import {
  type Setting,
  type SettingErrors,
  type SettingFields,
  submittedFields,
} from '../../../domain/setting.ts'
import { requireAdministrator } from '../../../middleware/administrator.server.ts'
import { Repository } from '../../../middleware/repository.server.ts'
import { routes } from '../../../routes.ts'
import type { RenderSettings } from '../render-settings.tsx'
import { saveSettings } from '../save-settings.ts'

type ValueRoutes = typeof routes.settings.organization | typeof routes.settings.invoicing

const notFound = () => new Response('Not Found', { status: 404 })

/**
 * The dialogs of one section's values (`9a`), each at an address of its own over the page. An
 * address that names none of `settings` is not found.
 */
export function createValuesController(
  section: ValueRoutes,
  settings: Readonly<Record<string, Setting>>,
  renderSettings: RenderSettings,
) {
  let settingOf = (value: string) => (Object.hasOwn(settings, value) ? settings[value]! : null)
  let question = (
    value: string,
    setting: Setting,
    values: SettingFields,
    errors: SettingErrors = {},
  ) => ({
    question: {
      action: section.save.href({ value }),
      errors,
      kind: 'value' as const,
      setting,
      values,
    },
  })

  return createController(section, {
    middleware: [requireAdministrator()],
    actions: {
      async ask(context) {
        let { value } = context.params
        let setting = settingOf(value)
        if (setting === null) return notFound()
        let stored = setting.read(await context.get(Repository).getSettings())
        return renderSettings(context, context.auth.identity, question(value, setting, stored))
      },

      async save(context) {
        let { value } = context.params
        let setting = settingOf(value)
        if (setting === null) return notFound()
        let fields = submittedFields(setting, context.formData)
        let errors = setting.errorsOf?.(fields) ?? {}
        if (Object.keys(errors).length > 0) {
          return renderSettings(
            context,
            context.auth.identity,
            question(value, setting, fields, errors),
            { status: 400 },
          )
        }
        return saveSettings(context, routes.settings.index.href(), (current) =>
          setting.change(fields, current),
        )
      },
    },
  })
}
