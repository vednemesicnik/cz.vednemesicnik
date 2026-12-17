import { createAction } from 'remix/router'

import { accessOf } from '../../auth/access.server.ts'
import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { readableGuide } from './guide-access.ts'
import { type GuideDependencies, renderGuide, renderMissing } from './render-guides.tsx'

/** A guide's page (`12b`–`12d`), or `12e` for one the person may not read or that is not there. */
export function createShowGuideAction(dependencies: GuideDependencies) {
  return createAction(routes.guides.show, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { membership } = await accessOf(context, person)
      let guide = await readableGuide(dependencies.guides, membership, context.params.key)
      if (guide === null) return renderMissing(context, person)
      return renderGuide(context, dependencies, person, membership, guide)
    },
  })
}
