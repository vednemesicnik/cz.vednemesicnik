import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { now } from '../../domain/time.ts'
import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { idParam } from '../settings/change-steps.ts'
import type { LinkActionDependencies } from './add-link.tsx'
import { accessOf, isKeptBy } from './link-access.ts'
import { backToLinks, notFound } from './link-steps.ts'
import { NOT_RESTORED_MESSAGE, restoredMessage } from './link-words.ts'

/**
 * _Vrátit_ in the toast after _Odebrat_ (`15c`): the link back where it stood, until the night
 * deletes it.
 */
export function createRestoreLinkAction({ links }: Pick<LinkActionDependencies, 'links'>) {
  return createAction(routes.links.restore, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { keeper, membership } = await accessOf(context, person)
      let id = idParam(context.params.id)
      let link = id === null ? null : await links.find(id)
      if (link !== null && !isKeptBy(membership, link)) return notFound()

      let result = link === null ? null : await links.restore(keeper, link.id, now())
      if (link === null || result?.ok !== true) {
        flashToast(context, { message: NOT_RESTORED_MESSAGE, tone: 'error' })
        return backToLinks()
      }
      flashToast(context, { message: restoredMessage(link.label), tone: 'neutral' })
      return backToLinks(`link-${link.id}`)
    },
  })
}
