import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { now } from '../../domain/time.ts'
import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { formText, rowIdParam } from '../settings/change-steps.ts'
import type { LinkActionDependencies } from './add-link.tsx'
import { accessOf } from '../../auth/access.server.ts'
import { isKeptBy, sectionKey } from './link-access.ts'
import { backToLinks, changedMeanwhile, notFound } from './link-steps.ts'
import { removedMessage } from './link-words.ts'

/**
 * _Odebrat_ (`15c`): no question first, and _Vrátit_ in the toast instead, which stays until the
 * next load. A link changed since the page was drawn is left as it is.
 */
export function createRemoveLinkAction({ links }: Pick<LinkActionDependencies, 'links'>) {
  return createAction(routes.links.remove, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { keeper, membership } = await accessOf(context, person)
      let id = rowIdParam(context.params.id)
      let link = id === null ? null : await links.find(id)
      if (!isKeptBy(membership, link)) return notFound()

      let anchor = `section-${sectionKey(link.sectionId)}`
      let version = Number(formText(context, 'version'))
      let result = await links.remove(keeper, link.id, version, now())
      if (!result.ok) return changedMeanwhile(context, anchor)

      flashToast(context, {
        action: { action: routes.links.restore.href({ id: String(link.id) }), label: 'Vrátit' },
        message: removedMessage(link.label),
        tone: 'neutral',
      })
      return backToLinks(anchor)
    },
  })
}
