import { createController } from 'remix/router'

import { routes } from '../../routes.ts'
import type { Applicant } from './applicant.server.tsx'

/** The form sent, the code step and what the code ends in (`10b`–`10d`). */
export default function createRequestController(applicant: Applicant) {
  return createController(routes.request, {
    actions: {
      code: applicant.code,
      create: applicant.create,
      resend: applicant.resend,
      sent: applicant.sent,
      verify: applicant.verify,
    },
  })
}
