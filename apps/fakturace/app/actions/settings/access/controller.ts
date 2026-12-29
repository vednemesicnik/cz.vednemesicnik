import { createController } from 'remix/router'

import { routes } from '../../../routes.ts'
import { createAddAccessAction } from './add-access.ts'
import { createCheckGroupsAction } from './check-groups.ts'
import type { AccessDependencies } from './dependencies.ts'
import {
  createAskRemoveAdministratorAction,
  createRemoveAdministratorAction,
} from './remove-administrator.ts'
import { createAskRemoveGroupAction, createRemoveGroupAction } from './remove-group.ts'

/**
 * _Přístup_ in Settings (`9a`, `9m`). Every action is an administrator's; the stores check it again
 * inside the change, so a role lost meanwhile is seen.
 */
export default function createAccessController(dependencies: AccessDependencies) {
  return createController(routes.settings.access, {
    actions: {
      add: createAddAccessAction(dependencies),
      askRemoveAdministrator: createAskRemoveAdministratorAction(dependencies),
      askRemoveGroup: createAskRemoveGroupAction(dependencies),
      checkGroups: createCheckGroupsAction(dependencies),
      removeAdministrator: createRemoveAdministratorAction(dependencies),
      removeGroup: createRemoveGroupAction(dependencies),
    },
  })
}
