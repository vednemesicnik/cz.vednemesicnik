import { createController } from 'remix/router'

import { routes } from '../../../routes.ts'
import { createAnswerWaitingAction, type PortalWaitingDependencies } from './answer-waiting.ts'

/** Portál's questions to Publikace (`apps/portal/docs/architecture.md` § Sources). */
export default function createPortalWaitingController(dependencies: PortalWaitingDependencies) {
  return createController(routes.api.portal, {
    actions: { waiting: createAnswerWaitingAction(dependencies) },
  })
}
