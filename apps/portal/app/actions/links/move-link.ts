import { createAction } from 'remix/router'
import { moveOf } from '@vednemesicnik/server-kit/order.server.ts'

import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { rowIdParam } from '../settings/change-steps.ts'
import type { LinkActionDependencies } from './add-link.tsx'
import { accessOf } from '../../auth/access.server.ts'
import { isKeptBy, sectionKey } from './link-access.ts'
import { backToLinks, changedMeanwhile, notFound } from './link-steps.ts'

/**
 * _Výš_ and _Níž_ in a section's order mode (`15c`), from the order the person saw: when somebody
 * changed it first, nothing moves and the mode shows the order as it is now. Either way the page
 * comes back to the same mode, at the moved link.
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

      let key = sectionKey(link.sectionId)
      let query = `?order=${key}`
      let move = moveOf(context)
      if (move === null) return new Response('Bad Request', { status: 400 })

      let result = await links.move(keeper, link.id, move.seen, move.to)
      if (!result.ok) return changedMeanwhile(context, `section-${key}`, query)
      return backToLinks(`link-${link.id}`, query)
    },
  })
}
