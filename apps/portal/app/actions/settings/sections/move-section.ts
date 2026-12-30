import { createAction } from 'remix/router'
import { backToOrder, moveOf } from '@vednemesicnik/server-kit/order.server.ts'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { now } from '../../../domain/time.ts'
import { requireAdministrator } from '../../../middleware/auth.server.ts'
import { ORDER_SECTIONS_QUERY, routes } from '../../../routes.ts'
import { CHANGED_MESSAGE } from '../../links/link-words.ts'
import { rowIdParam, roleLost } from '../change-steps.ts'
import type { SectionActionDependencies } from './add-section.tsx'

/**
 * One move in the sections' order mode (`20a`), by a button or a drag, from the order the
 * administrator saw: when somebody changed it first, nothing moves and the mode shows the order as
 * it is now, with the links' sentence for a change refused. Either way the page comes back to the
 * same mode, at the section.
 */
export function createMoveSectionAction({ sections }: Pick<SectionActionDependencies, 'sections'>) {
  return createAction(routes.settings.sections.move, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let id = rowIdParam(context.params.id)
      let move = moveOf(context)
      if (id === null || move === null) return new Response('Bad Request', { status: 400 })

      let result = await sections.move(context.auth.identity.email, id, move.seen, move.to, now())
      if (!result.ok) {
        if (result.reason === 'not-admin') return roleLost(context)
        flashToast(context, { message: CHANGED_MESSAGE, tone: 'error' })
      }
      return backToOrder(context, {
        anchor: `section-${id}`,
        href: `${routes.settings.index.href()}${ORDER_SECTIONS_QUERY}`,
        id,
        isRefused: !result.ok,
        move,
      })
    },
  })
}
