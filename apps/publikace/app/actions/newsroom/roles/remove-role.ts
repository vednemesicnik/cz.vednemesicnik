import { rowIdParam } from '@vednemesicnik/server-kit/settings-change.server.ts'
import {
  type HeldRole,
  holderCount,
  ROLE_GONE_TOAST,
  roleRemovedToast,
} from '../../../domain/role-list.ts'
import type { RosterState } from '../../../domain/roster.ts'
import { flashToast } from '../../../middleware/toasts.server.ts'
import { routes } from '../../../routes.ts'
import { editorAction } from '../../issues/editor-action.ts'
import { notFound } from '../../issues/not-found.ts'
import { IN_THE_WAY, type PageContext } from '../../issues/render.tsx'
import { listHref } from '../list-address.ts'
import { administratorsOnly, roleLost } from '../page-context.ts'
import { backToRoles, heldRolesOf, roleStoreOf } from './page-context.ts'
import { renderRoles } from './render-roles.tsx'
import type { RolesDialog } from './roles-page.tsx'

/** Asks about a role nobody has, and says of another who has it (`17d`). */
function removeDialog(
  role: HeldRole,
  { isHeldMeanwhile, isLast }: { isHeldMeanwhile: boolean; isLast: boolean },
): RolesDialog {
  let cancelHref = routes.newsroom.roles.index.href()
  let { holders, id, isPreselectedForArticles, name } = role
  if (holderCount(holders) > 0) {
    let state: RosterState = holders.newsroom.length > 0 ? 'newsroom' : 'former'
    return {
      cancelHref,
      holders,
      holdersHref: listHref({ page: 1, query: name, state }),
      isHeldMeanwhile,
      kind: 'held',
      name,
    }
  }
  return {
    action: routes.newsroom.roles.remove.href({ id }),
    cancelHref,
    isLast,
    isPreselectedForArticles,
    kind: 'remove',
    name,
  }
}

/* Whoever removed it first did what was wanted, so it is no error. */
function alreadyGone(context: PageContext & Parameters<typeof flashToast>[0]): Response {
  flashToast(context, ROLE_GONE_TOAST)
  return backToRoles(context, null)
}

export const askRemoveRoleAction = editorAction(
  routes.newsroom.roles.askRemove,
  async (context) => {
    let editor = context.auth.identity
    if (!editor.isAdmin) return administratorsOnly()
    let id = rowIdParam(context.params.id)
    if (id === null) return notFound()
    let roles = await heldRolesOf(context)
    let role = roles.find((held) => held.id === id)
    if (role === undefined) return alreadyGone(context)
    let dialog = removeDialog(role, { isHeldMeanwhile: false, isLast: roles.length === 1 })
    return renderRoles(context, editor, dialog)
  },
)

/* A role somebody got since the question stays, and the dialog then says who has it. */
export const removeRoleAction = editorAction(routes.newsroom.roles.remove, async (context) => {
  let editor = context.auth.identity
  if (!editor.isAdmin) return roleLost(context)
  let id = rowIdParam(context.params.id)
  if (id === null) return notFound()
  let outcome = await roleStoreOf(context).remove(id)
  if (outcome.kind === 'gone') return alreadyGone(context)
  if (outcome.kind === 'removed') {
    flashToast(context, roleRemovedToast(outcome.name))
    return backToRoles(context, null)
  }
  let roles = await heldRolesOf(context)
  let role = roles.find((held) => held.id === id)
  if (role === undefined) return alreadyGone(context)
  let dialog = removeDialog(role, { isHeldMeanwhile: true, isLast: roles.length === 1 })
  return renderRoles(context, editor, dialog, { status: IN_THE_WAY })
})
