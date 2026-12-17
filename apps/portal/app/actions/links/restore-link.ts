import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { now } from '../../domain/time.ts'
import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { rowIdParam } from '../settings/change-steps.ts'
import type { LinkActionDependencies } from './add-link.tsx'
import { accessOf } from '../../auth/access.server.ts'
import { isKeptBy } from './link-access.ts'
import { backToLinks } from './link-steps.ts'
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
      let id = rowIdParam(context.params.id)
      let found = id === null ? null : await links.find(id)
      /* One the person may not keep answers as one already deleted, so that whether it exists
         leaks nothing (`security.md` § Who sees what). */
      let link = found !== null && isKeptBy(membership, found) ? found : null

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
