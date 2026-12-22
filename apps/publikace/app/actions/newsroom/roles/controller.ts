import { createController } from 'remix/router'

import type { SignedInUntilCookie } from '../../../auth/session.server.ts'
import { requireEditor } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { addRoleAction, newRoleAction } from './add-role.ts'
import { askEditRoleAction, editRoleAction } from './edit-role.ts'
import { moveRoleAction } from './move-role.ts'
import { askRemoveRoleAction, removeRoleAction } from './remove-role.ts'
import { showRolesAction } from './show-roles.ts'

/** `/newsroom/roles/…`: the newsroom's roles, which each action keeps to administrators (`17a`–`17d`). */
export default function createRolesController(signedInUntil: SignedInUntilCookie) {
  return createController(routes.newsroom.roles, {
    middleware: [requireEditor(signedInUntil)],
    actions: {
      index: showRolesAction,
      new: newRoleAction,
      add: addRoleAction,
      askEdit: askEditRoleAction,
      edit: editRoleAction,
      move: moveRoleAction,
      askRemove: askRemoveRoleAction,
      remove: removeRoleAction,
    },
  })
}
