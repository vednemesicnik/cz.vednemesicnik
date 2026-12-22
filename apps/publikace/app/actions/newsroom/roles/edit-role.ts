import { rowIdParam } from '@vednemesicnik/server-kit/settings-change.server.ts'
import {
  type CheckedRole,
  checkRole,
  type RoleFieldError,
  type RoleInput,
  sameNameError,
} from '../../../domain/public/role-form.ts'
import {
  type HeldRole,
  holderCount,
  renameNote,
  ROLE_GONE_TOAST,
  ROLE_GONE_UNSAVED_TOAST,
  roleChangedToast,
  roleSavedToast,
} from '../../../domain/role-list.ts'
import { flashToast } from '../../../middleware/toasts.server.ts'
import { routes } from '../../../routes.ts'
import { editorAction } from '../../issues/editor-action.ts'
import { notFound } from '../../issues/not-found.ts'
import { formText } from '../../issues/page-context.ts'
import { REFUSED } from '../../issues/render.tsx'
import { administratorsOnly, roleLost } from '../page-context.ts'
import { backToRoles, heldRolesOf, roleStoreOf } from './page-context.ts'
import {
  ROLE_NAME_FIELD,
  ROLE_SEEN_NAME_FIELD,
  ROLE_SEEN_WEB_LABEL_FIELD,
  ROLE_WEB_LABEL_FIELD,
} from './public/role-form.tsx'
import { renderRoles } from './render-roles.tsx'
import type { RolesDialog } from './roles-page.tsx'

function editDialog(
  { holders, id }: HeldRole,
  form: { errors: readonly RoleFieldError[]; seen: CheckedRole; values: RoleInput },
): RolesDialog {
  return {
    form: {
      ...form,
      action: routes.newsroom.roles.edit.href({ id }),
      cancelHref: routes.newsroom.roles.index.href(),
      confirmLabel: 'Uložit',
      note: renameNote(holderCount(holders)),
      pendingLabel: 'Ukládá se…',
    },
    kind: 'form',
    title: 'Upravit roli',
  }
}

/* `17c`: the role as it is. An address of one removed meanwhile leads back to the list. */
export const askEditRoleAction = editorAction(routes.newsroom.roles.askEdit, async (context) => {
  let editor = context.auth.identity
  if (!editor.isAdmin) return administratorsOnly()
  let id = rowIdParam(context.params.id)
  if (id === null) return notFound()
  let role = (await heldRolesOf(context)).find((held) => held.id === id)
  if (role === undefined) {
    flashToast(context, ROLE_GONE_TOAST, 'error')
    return backToRoles(context, null)
  }
  let shown = { name: role.name, webLabel: role.webLabel }
  return renderRoles(context, editor, editDialog(role, { errors: [], seen: shown, values: shown }))
})

/*
 * Saved only over the role the form showed. What another administrator changed or removed meanwhile
 * closes the dialog with the reason, before any message of a field.
 */
export const editRoleAction = editorAction(routes.newsroom.roles.edit, async (context) => {
  let editor = context.auth.identity
  if (!editor.isAdmin) return roleLost(context)
  let id = rowIdParam(context.params.id)
  if (id === null) return notFound()
  let gone = () => {
    flashToast(context, ROLE_GONE_UNSAVED_TOAST, 'error')
    return backToRoles(context, null)
  }
  let seen = {
    name: formText(context, ROLE_SEEN_NAME_FIELD),
    webLabel: formText(context, ROLE_SEEN_WEB_LABEL_FIELD),
  }
  let changedMeanwhile = (present: CheckedRole) => {
    flashToast(context, roleChangedToast(seen, present), 'error')
    return backToRoles(context, id)
  }

  let role = (await heldRolesOf(context)).find((held) => held.id === id)
  if (role === undefined) return gone()
  if (role.name !== seen.name || role.webLabel !== seen.webLabel) return changedMeanwhile(role)

  let input = {
    name: formText(context, ROLE_NAME_FIELD),
    webLabel: formText(context, ROLE_WEB_LABEL_FIELD),
  }
  let refused = (errors: readonly RoleFieldError[]) =>
    renderRoles(context, editor, editDialog(role, { errors, seen, values: input }), {
      status: REFUSED,
    })
  let checked = checkRole(input)
  if (!checked.ok) return refused(checked.errors)
  let outcome = await roleStoreOf(context).edit({ id, role: checked.role, seen })
  switch (outcome.kind) {
    case 'saved':
      flashToast(context, roleSavedToast(checked.role.webLabel, outcome.sharedWith))
      return backToRoles(context, id)
    case 'same-name':
      return refused([sameNameError(outcome.name)])
    case 'changed-meanwhile':
      return changedMeanwhile(outcome.role)
    case 'gone':
      return gone()
  }
})
