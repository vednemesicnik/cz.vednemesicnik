import { createController } from 'remix/router'

import { routes } from '../../../routes.ts'
import type { CandidateActions } from './candidate.server.tsx'

/** The application for membership (`10q`–`10y`): the details, the code, the signed declaration. */
export default function createMembershipFormController(candidate: CandidateActions) {
  return createController(routes.form.membership, { actions: candidate })
}
