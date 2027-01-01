import { createAction } from 'remix/router'

import { today } from '../../../domain/dates.ts'
import { requireMember } from '../../../middleware/member.server.tsx'
import { Repository } from '../../../middleware/repository.server.ts'
import { routes } from '../../../routes.ts'
import { customerNotFound } from '../customer-not-found.ts'
import { readCustomerRecord } from '../customer-record.ts'
import { RulesPage } from './rules-page.tsx'

/** _Opakování_ of one customer (`1z`, `1f`). */
export const showRules = createAction(routes.customers.recurrence.index, {
  middleware: [requireMember()],
  async handler(context) {
    let record = await readCustomerRecord(context.get(Repository), context.params.id)
    if (record === null) return customerNotFound()

    return context.render(<RulesPage {...record} editor={context.auth.identity} today={today()} />)
  },
})
