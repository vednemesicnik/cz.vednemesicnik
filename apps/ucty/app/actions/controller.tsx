import { createController } from 'remix/router'

import { routes } from '../routes.ts'
import type { Applicant } from './request/applicant.server.tsx'

/** `/`: the applicant's form (`10a`, `10e`). */
export default function createHomeController(applicant: Applicant) {
  return createController(routes, { actions: { home: applicant.home } })
}
