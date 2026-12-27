import { createAction } from 'remix/router'
import { addAdministrator } from '@vednemesicnik/server-kit/sign-in/administrator-steps.server.ts'
import type { AdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'

import { now } from '../../../domain/time.ts'
import { requireAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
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
      let answer = await addAdministrator(context, {
        administrators,
        at: now(),
        by: person.email,
        domain,
        home: routes.home.href(),
        settings: routes.settings.index.href(),
      })
      if (answer instanceof Response) return answer
      return renderSettings(context, person, { refusedAdministrator: answer }, { status: 400 })
    },
  })
}
