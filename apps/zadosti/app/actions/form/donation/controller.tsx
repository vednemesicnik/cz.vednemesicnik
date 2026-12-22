import { createController } from 'remix/router'

import { routes } from '../../../routes.ts'
import type { DonorActions } from './donor.server.tsx'

/** The donation's public form (`10i`–`10l`), the code step and what the code ends in (`10m`). */
export default function createDonationFormController(donor: DonorActions) {
  return createController(routes.form.donation, { actions: donor })
}
