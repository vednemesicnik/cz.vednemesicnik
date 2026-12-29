import { roleLost, rowIdParam } from '@vednemesicnik/server-kit/settings-change.server.ts'
import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import { requireAdministrator } from '../../../middleware/administrator.server.ts'
import { routes } from '../../../routes.ts'
import type { AccessDependencies } from './dependencies.ts'

/** The question before a group is removed, over the page (`9m`). */
export function createAskRemoveGroupAction({
  accessGroups,
  renderSettings,
}: Pick<AccessDependencies, 'accessGroups' | 'renderSettings'>) {
  return createAction(routes.settings.access.askRemoveGroup, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let listed = await accessGroups.list()
      let group = listed.find(({ id }) => id === context.params.id)
      if (group === undefined) return redirect(routes.settings.index.href(), 303)
      return renderSettings(context, context.auth.identity, {
        question: { group, isLast: listed.length === 1, kind: 'group' },
      })
    },
  })
}

/** Its _Odebrat skupinu_. */
export function createRemoveGroupAction({
  accessGroups,
}: Pick<AccessDependencies, 'accessGroups'>) {
  return createAction(routes.settings.access.removeGroup, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let id = rowIdParam(context.params.id)
      if (id !== null) {
        let result = await accessGroups.remove(context.auth.identity.email, id)
        /* A group somebody else has removed meanwhile is gone, which is what was asked for. */
        if (!result.ok && result.reason === 'not-admin') {
          return roleLost(context, routes.invoices.index.href())
        }
      }
      return redirect(routes.settings.index.href(), 303)
    },
  })
}
