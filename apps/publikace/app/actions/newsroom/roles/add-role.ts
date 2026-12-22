import {
  checkRole,
  type RoleFieldError,
  type RoleInput,
  sameNameError,
} from '../../../domain/public/role-form.ts'
import { roleAddedToast } from '../../../domain/role-list.ts'
import { ADD_ROLE_LABEL } from '../../../domain/roster-list.ts'
import { flashToast } from '../../../middleware/toasts.server.ts'
import { routes } from '../../../routes.ts'
import { editorAction } from '../../issues/editor-action.ts'
import { formText } from '../../issues/page-context.ts'
import { REFUSED } from '../../issues/render.tsx'
import { administratorsOnly, roleLost } from '../page-context.ts'
import { backToRoles, roleStoreOf } from './page-context.ts'
import { ROLE_NAME_FIELD, ROLE_WEB_LABEL_FIELD } from './public/role-form.tsx'
import { renderRoles } from './render-roles.tsx'
import type { RolesDialog } from './roles-page.tsx'

function addDialog(errors: readonly RoleFieldError[], values: RoleInput): RolesDialog {
  return {
    form: {
      action: routes.newsroom.roles.add.href(),
      cancelHref: routes.newsroom.roles.index.href(),
      confirmLabel: 'Přidat',
      errors,
      note: null,
      pendingLabel: 'Přidává se…',
      seen: null,
      values,
    },
    kind: 'form',
    title: ADD_ROLE_LABEL,
  }
}

export const newRoleAction = editorAction(routes.newsroom.roles.new, (context) => {
  let editor = context.auth.identity
  if (!editor.isAdmin) return administratorsOnly()
  return renderRoles(context, editor, addDialog([], { name: '', webLabel: '' }))
})

/* `17c`: the new role goes last. */
export const addRoleAction = editorAction(routes.newsroom.roles.add, async (context) => {
  let editor = context.auth.identity
  if (!editor.isAdmin) return roleLost(context)
  let input = {
    name: formText(context, ROLE_NAME_FIELD),
    webLabel: formText(context, ROLE_WEB_LABEL_FIELD),
  }
  let refused = (errors: readonly RoleFieldError[]) =>
    renderRoles(context, editor, addDialog(errors, input), { status: REFUSED })
  let checked = checkRole(input)
  if (!checked.ok) return refused(checked.errors)
  let outcome = await roleStoreOf(context).add(checked.role)
  if (outcome.kind === 'same-name') return refused([sameNameError(outcome.name)])
  flashToast(context, roleAddedToast(checked.role, outcome.sharedWith))
  return backToRoles(context, outcome.id)
})
