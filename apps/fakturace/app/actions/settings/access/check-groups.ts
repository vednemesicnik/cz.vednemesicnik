import { answerUnknownGroups } from '@vednemesicnik/server-kit/sign-in/unknown-groups.server.ts'
import { createAction } from 'remix/router'

import { requireAdministrator } from '../../../middleware/administrator.server.ts'
import { routes } from '../../../routes.ts'
import type { AccessDependencies } from './dependencies.ts'

/** Which of the listed groups the membership service does not know, for the notes under them. */
export function createCheckGroupsAction({
  accessGroups,
  checkMembership,
}: Pick<AccessDependencies, 'accessGroups' | 'checkMembership'>) {
  return createAction(routes.settings.access.checkGroups, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let groups = [...(await accessGroups.emails())]
      return answerUnknownGroups(checkMembership, context.auth.identity.email, groups)
    },
  })
}
