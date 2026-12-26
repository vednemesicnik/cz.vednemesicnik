import { createAction } from 'remix/router'
import { backToOrder, moveOf } from '@vednemesicnik/server-kit/order.server.ts'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { rowIdParam } from '../settings/change-steps.ts'
import type { LinkActionDependencies } from './add-link.tsx'
import { accessOf } from '../../auth/access.server.ts'
import { isKeptBy, sectionKey } from './link-access.ts'
import { linkAnchor, notFound, orderHref } from './link-steps.ts'
import { CHANGED_MESSAGE } from './link-words.ts'

/**
 * One move in a section's order mode (`15c`), by a button or a drag, from the order the person saw:
 * when somebody changed it first, nothing moves and the mode shows the order as it is now. Either
 * way the page comes back to the mode of the section the link is in, at the link.
 */
export function createMoveLinkAction({ links }: Pick<LinkActionDependencies, 'links'>) {
  return createAction(routes.links.move, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { keeper, membership } = await accessOf(context, person)
      let id = rowIdParam(context.params.id)
      let link = id === null ? null : await links.find(id)
      if (!isKeptBy(membership, link)) return notFound()

      let move = moveOf(context)
      if (move === null) return new Response('Bad Request', { status: 400 })

      let result = await links.move(keeper, link.id, move.seen, move.to)
      if (!result.ok) flashToast(context, { message: CHANGED_MESSAGE, tone: 'error' })
      return backToOrder(context, {
        anchor: linkAnchor(link.id),
        href: orderHref(sectionKey(link.sectionId)),
        id: link.id,
        isRefused: !result.ok,
        move,
      })
    },
  })
}
