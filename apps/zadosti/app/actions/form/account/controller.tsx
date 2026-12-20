import { createController } from 'remix/router'

import { routes } from '../../../routes.ts'
import type { Applicant } from './applicant.server.tsx'

/** The account's public form (`10a`, `10e`), the code step and what the code ends in (`10b`–`10d`). */
export default function createRequestController(applicant: Applicant) {
  return createController(routes.form.account, {
    actions: {
      code: applicant.code,
      create: applicant.create,
      index: applicant.home,
      resend: applicant.resend,
      sent: applicant.sent,
      verify: applicant.verify,
    },
  })
}
