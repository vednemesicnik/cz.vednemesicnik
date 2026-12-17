import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { InvitableGroupStore } from '../../../data/invitable-groups.server.ts'
import { removedGroupMessage } from '../../../domain/invitable-group.ts'
import { requireAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { backToGroups } from './back-to-groups.ts'
import { roleLost, rowIdParam } from '../change-steps.ts'

/** _Odebrat_ in _Skupiny k pozvání_ (`16b`). What was invited through the group stays. */
export function createRemoveGroupAction(
  invitableGroups: Pick<InvitableGroupStore, 'list' | 'remove'>,
) {
  return createAction(routes.settings.invitableGroups.remove, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let id = rowIdParam(context.params.id)
      let group = (await invitableGroups.list()).find((candidate) => candidate.id === id)
      // Somebody else removed it meanwhile: the list says so by itself.
      if (group === undefined) return backToGroups()

      let result = await invitableGroups.remove(context.auth.identity.email, group.id)
      if (!result.ok && result.reason === 'not-admin') return roleLost(context)
      if (result.ok) {
        flashToast(context, {
          message: removedGroupMessage(group.email, group.name),
          tone: 'neutral',
        })
      }
      return backToGroups()
    },
  })
}
