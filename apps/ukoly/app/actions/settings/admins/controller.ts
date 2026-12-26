import { createController } from 'remix/router'

import { routes } from '../../../routes.ts'
import {
  type AdministratorActionDependencies,
  createAddAdministratorAction,
} from './add-administrator.ts'
import {
  createAskRemoveAdministratorAction,
  createRemoveAdministratorAction,
} from './remove-administrator.ts'

/** Settings › _Správci_ (`20a`): adding an administrator, and removing one after a question. */
export default function createAdministratorsController(
  dependencies: AdministratorActionDependencies,
) {
  return createController(routes.settings.admins, {
    actions: {
      add: createAddAdministratorAction(dependencies),
      askRemove: createAskRemoveAdministratorAction(dependencies),
      remove: createRemoveAdministratorAction(dependencies),
    },
  })
}
