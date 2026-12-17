import { createController } from 'remix/router'

import { routes } from '../../../routes.ts'
import { type AdminActionDependencies, createAddAdminAction } from './add-admin.ts'
import { createAskRemoveAdminAction, createRemoveAdminAction } from './remove-admin.tsx'

/** Settings › _Správci_ (`20a`): adding an administrator, and removing one after a question. */
export default function createAdminsController(dependencies: AdminActionDependencies) {
  return createController(routes.settings.admins, {
    actions: {
      add: createAddAdminAction(dependencies),
      askRemove: createAskRemoveAdminAction(dependencies),
      remove: createRemoveAdminAction(dependencies),
    },
  })
}
