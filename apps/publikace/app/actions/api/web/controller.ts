import { createController } from 'remix/router'

import { routes } from '../../../routes.ts'
import { createAnswerRosterAction, type WebRosterDependencies } from './roster.ts'

/** The web's questions to Publikace. */
export default function createWebController(dependencies: WebRosterDependencies) {
  return createController(routes.api.web, {
    actions: { roster: createAnswerRosterAction(dependencies) },
  })
}
