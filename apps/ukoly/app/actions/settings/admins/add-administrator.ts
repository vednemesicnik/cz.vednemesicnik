import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { formText } from '@vednemesicnik/server-kit/settings-change.server.ts'
import {
  administratorAddedMessage,
  checkAddress,
  duplicateMessage,
} from '@vednemesicnik/server-kit/sign-in/access-address.ts'
import type { AdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'

import { now } from '../../../domain/time.ts'
import { requireAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { backToSettings, roleLost } from '../change-steps.ts'
import type { RenderSettings } from '../render-settings.tsx'

export type AdministratorActionDependencies = {
  administrators: AdministratorStore
  /** Without the `@`. */
  domain: string
  renderSettings: RenderSettings
}

/** _Přidat_ under _Správci_ (`20a`): an account on the domain becomes an administrator. */
export function createAddAdministratorAction({
  administrators,
  domain,
  renderSettings,
}: AdministratorActionDependencies) {
  return createAction(routes.settings.admins.add, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let person = context.auth.identity
      let value = formText(context, 'email')
      let refuse = (error: string) =>
        renderSettings(context, person, { adminForm: { error, value } }, { status: 400 })

      let address = checkAddress(value, domain)
      if (!address.ok) return refuse(address.message)

      let result = await administrators.add(person.email, address.email, now())
      if (!result.ok) {
        if (result.reason === 'not-admin') return roleLost(context)
        return refuse(duplicateMessage('account', address.email))
      }
      flashToast(context, { message: administratorAddedMessage(address.email), tone: 'neutral' })
      return backToSettings()
    },
  })
}
