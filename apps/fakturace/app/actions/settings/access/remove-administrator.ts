import {
  askedAdministrator,
  removeAdministrator,
} from '@vednemesicnik/server-kit/sign-in/administrator-steps.server.ts'
import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import { requireAdministrator } from '../../../middleware/administrator.server.ts'
import { routes } from '../../../routes.ts'
import type { AccessDependencies } from './dependencies.ts'

/** The question before an administrator is removed, over the page (`9m`). */
export function createAskRemoveAdministratorAction({
  administrators,
  renderSettings,
}: Pick<AccessDependencies, 'administrators' | 'renderSettings'>) {
  return createAction(routes.settings.access.askRemoveAdministrator, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let editor = context.auth.identity
      let administrator = await askedAdministrator({
        administrators,
        id: context.params.id,
        self: editor.email,
      })
      if (administrator === null) return redirect(routes.settings.index.href(), 303)
      return renderSettings(context, editor, {
        question: { administrator, kind: 'administrator' },
      })
    },
  })
}

/** Its _Odebrat správce_. */
export function createRemoveAdministratorAction({
  administrators,
}: Pick<AccessDependencies, 'administrators'>) {
  return createAction(routes.settings.access.removeAdministrator, {
    middleware: [requireAdministrator()],
    handler: (context) =>
      removeAdministrator(context, {
        administrators,
        by: context.auth.identity.email,
        home: routes.invoices.index.href(),
        id: context.params.id,
        settings: routes.settings.index.href(),
      }),
  })
}
