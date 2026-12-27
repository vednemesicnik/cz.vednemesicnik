import { createAction } from 'remix/router'
import {
  askedAdministrator,
  removeAdministrator,
} from '@vednemesicnik/server-kit/sign-in/administrator-steps.server.ts'

import { requireAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { backToSettings } from '../change-steps.ts'
import type { AdministratorActionDependencies } from './add-administrator.ts'

/** _Odebrat_ of an administrator: the question over Settings. */
export function createAskRemoveAdministratorAction({
  administrators,
  renderSettings,
}: AdministratorActionDependencies) {
  return createAction(routes.settings.admins.askRemove, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let person = context.auth.identity
      let { id } = context.params
      let administrator = await askedAdministrator({ administrators, id, self: person.email })
      if (administrator === null) return backToSettings()
      return renderSettings(context, person, {
        question: { administrator, kind: 'administrator-removal' },
      })
    },
  })
}

/** The question's _Odebrat správce_: the account no longer administers, from its next request. */
export function createRemoveAdministratorAction({
  administrators,
}: AdministratorActionDependencies) {
  return createAction(routes.settings.admins.remove, {
    middleware: [requireAdministrator()],
    handler: (context) =>
      removeAdministrator(context, {
        administrators,
        by: context.auth.identity.email,
        home: routes.home.href(),
        id: context.params.id,
        settings: routes.settings.index.href(),
      }),
  })
}
