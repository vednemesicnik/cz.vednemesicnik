import { createAction } from 'remix/router'
import { rowIdParam } from '@vednemesicnik/server-kit/settings-change.server.ts'

import { requireAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { backToSettings, roleLost } from '../change-steps.ts'
import type { AdministratorActionDependencies } from './add-administrator.ts'

/**
 * _Odebrat_ of an administrator: the question over Settings. One's own row and the last
 * administrator's have no _Odebrat_, so their address only leads back.
 */
export function createAskRemoveAdministratorAction({
  administrators,
  renderSettings,
}: AdministratorActionDependencies) {
  return createAction(routes.settings.admins.askRemove, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let person = context.auth.identity
      let id = rowIdParam(context.params.id)
      let listed = await administrators.list()
      let administrator = listed.find((candidate) => candidate.id === id)
      if (
        administrator === undefined ||
        administrator.email === person.email ||
        listed.length <= 1
      ) {
        return backToSettings()
      }
      return renderSettings(context, person, {
        question: { administrator, kind: 'administrator-removal' },
      })
    },
  })
}

/** The question's _Odebrat_: the account no longer administers, from its next request. */
export function createRemoveAdministratorAction({
  administrators,
}: AdministratorActionDependencies) {
  return createAction(routes.settings.admins.remove, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let id = rowIdParam(context.params.id)
      if (id === null) return backToSettings()
      let result = await administrators.remove(context.auth.identity.email, id)
      // Only one's own row and the last administrator lack _Odebrat_; their refusal says nothing.
      if (!result.ok && result.reason === 'not-admin') return roleLost(context)
      return backToSettings()
    },
  })
}
