import { createController } from 'remix/router'

import { routes } from '../../routes.ts'
import { createAddGuideAction, createShowAddGuideAction } from './add-guide.tsx'
import { createAskDeleteGuideAction, createDeleteGuideAction } from './delete-guide.tsx'
import { createShowEditGuideAction, createUpdateGuideAction } from './edit-guide.tsx'
import type { GuideDependencies } from './render-guides.tsx'
import { createShowGuideAction } from './show-guide.tsx'
import { createShowGuidesAction } from './show-guides.tsx'

/**
 * Návody (`12a`–`13e`): a guide is read by the members of its section, or by everybody signed in
 * when it is shared; it is written by those of them who are in the association too (decision 8).
 */
export default function createGuidesController(dependencies: GuideDependencies) {
  return createController(routes.guides, {
    actions: {
      index: createShowGuidesAction(dependencies),
      add: createShowAddGuideAction(dependencies),
      create: createAddGuideAction(dependencies),
      show: createShowGuideAction(dependencies),
      edit: createShowEditGuideAction(dependencies),
      update: createUpdateGuideAction(dependencies),
      askDelete: createAskDeleteGuideAction(dependencies),
      remove: createDeleteGuideAction(dependencies),
    },
  })
}
