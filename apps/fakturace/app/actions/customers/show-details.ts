import { createAction } from 'remix/router'

import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { customerNotFound } from './customer-not-found.ts'
import { readCustomerRecord } from './customer-record.ts'
import { renderDetails } from './render-details.tsx'

/** _Údaje_ of one customer, to be read (`1l`, `1u`). */
export const showDetails = createAction(routes.customers.details, {
  middleware: [requireMember()],
  async handler(context) {
    let record = await readCustomerRecord(context.get(Repository), context.params.id)
    return record === null ? customerNotFound() : renderDetails(context, record)
  },
})
