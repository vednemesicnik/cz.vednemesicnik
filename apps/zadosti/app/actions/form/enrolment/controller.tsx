import { createController } from 'remix/router'

import { routes } from '../../../routes.ts'
import type { EnrolleeActions } from './enrollee.server.tsx'

/** The enrolment's public form (`10n`, `10o`), the code step and what the code ends in (`10p`). */
export default function createEnrolmentFormController(enrollee: EnrolleeActions) {
  return createController(routes.form.enrolment, { actions: enrollee })
}
