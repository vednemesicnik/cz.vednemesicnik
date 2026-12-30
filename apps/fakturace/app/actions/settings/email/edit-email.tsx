import { createAction } from 'remix/router'

import { EMAIL_TEXTS, submittedFields } from '../../../domain/setting.ts'
import { requireAdministrator } from '../../../middleware/administrator.server.ts'
import { Repository } from '../../../middleware/repository.server.ts'
import { routes } from '../../../routes.ts'
import { saveSettings } from '../save-settings.ts'
import { EmailPage } from './email-page.tsx'

/** The page of the default texts. */
export const showEmail = createAction(routes.settings.email, {
  middleware: [requireAdministrator()],
  async handler(context) {
    let settings = await context.get(Repository).getSettings()
    return context.render(
      <EmailPage editor={context.auth.identity} values={EMAIL_TEXTS.read(settings)} />,
    )
  },
})

/** Its _Uložit_. Neither text can be refused: an empty one is what the association wants. */
export const saveEmail = createAction(routes.settings.saveEmail, {
  middleware: [requireAdministrator()],
  handler(context) {
    let fields = submittedFields(EMAIL_TEXTS, context.formData)
    return saveSettings(context, routes.settings.email.href(), (stored) =>
      EMAIL_TEXTS.change(fields, stored),
    )
  },
})
