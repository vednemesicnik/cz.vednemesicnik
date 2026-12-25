import { createController } from 'remix/router'

import type { InvitableGroupStore } from '../../../data/invitable-groups.server.ts'
import type { Directory } from '../../../directory/directory.server.ts'
import type { AppAccount } from '@vednemesicnik/server-kit/app-account/connect-steps.server.ts'
import { routes } from '../../../routes.ts'
import type { RenderSettings } from '../render-settings.tsx'
import { createAddGroupAction } from './add-group.ts'
import { createRemoveGroupAction } from './remove-group.ts'

/** _Skupiny k pozvání_ (`16a`): the groups a meeting may invite, an administrator's to change. */
export default function createInvitableGroupsController(dependencies: {
  account: AppAccount
  directory: Pick<Directory, 'members'>
  /** Without the `@`. */
  domain: string
  invitableGroups: InvitableGroupStore
  renderSettings: RenderSettings
}) {
  return createController(routes.settings.invitableGroups, {
    actions: {
      add: createAddGroupAction(dependencies),
      remove: createRemoveGroupAction(dependencies.invitableGroups),
    },
  })
}
