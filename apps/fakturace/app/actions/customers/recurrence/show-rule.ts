import { createAction } from 'remix/router'

import { requireMember } from '../../../middleware/member.server.tsx'
import { Repository } from '../../../middleware/repository.server.ts'
import { routes } from '../../../routes.ts'
import { renderRule } from './render-rule.tsx'
import { readRuleRecord } from './rule-record.ts'

/** The page of one standing order (`4e`). */
export const showRule = createAction(routes.customers.recurrence.rule, {
  middleware: [requireMember()],
  async handler(context) {
    let record = await readRuleRecord(context.get(Repository), context.params)
    return record instanceof Response ? record : renderRule(context, record)
  },
})
