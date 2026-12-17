import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { redirect } from 'remix/response/redirect'

import { accessOf } from '../../auth/access.server.ts'
import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { canWrite, readableGuide } from './guide-access.ts'
import { notKeeper } from './guide-steps.ts'
import { deletedMessage, NOT_DELETED_MESSAGE } from './guide-words.ts'
import { type GuideDependencies, renderGuide, renderMissing } from './render-guides.tsx'

/**
 * _Smazat návod…_ (`13d`): the question over the guide's page, at an address of its own so it
 * needs no script. Somebody who may read the guide but not write it gets `12e`, as for a guide
 * they cannot see.
 */
export function createAskDeleteGuideAction(dependencies: GuideDependencies) {
  return createAction(routes.guides.askDelete, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { membership } = await accessOf(context, person)
      let guide = await readableGuide(dependencies.guides, membership, context.params.key)
      if (guide === null || !canWrite(membership, guide.sectionId)) {
        return renderMissing(context, person)
      }
      return renderGuide(context, dependencies, person, membership, guide, true)
    },
  })
}

/** The dialog's _Smazat návod_: the guide and its history, with no way back (decision 13). */
export function createDeleteGuideAction({ guides }: GuideDependencies) {
  return createAction(routes.guides.remove, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { keeper, membership } = await accessOf(context, person)
      let guide = await readableGuide(guides, membership, context.params.key)
      if (guide === null || !canWrite(membership, guide.sectionId)) {
        return renderMissing(context, person)
      }

      /* The right is checked again in the transaction, since it may go in between. */
      let result = await guides.remove(keeper, guide.id)
      if (!result.ok && result.reason === 'not-found') return renderMissing(context, person)
      if (!result.ok) return notKeeper(context, guide.key, NOT_DELETED_MESSAGE)
      flashToast(context, { message: deletedMessage(guide.title), tone: 'neutral' })
      return redirect(routes.guides.index.href(), 303)
    },
  })
}
