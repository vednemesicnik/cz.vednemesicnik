import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import type { Customer } from '../../../domain/customer.ts'
import { authorOf } from '../../../domain/person.ts'
import type { RecurrencePlan } from '../../../domain/recurrence.ts'
import { requireMember } from '../../../middleware/member.server.tsx'
import { Repository } from '../../../middleware/repository.server.ts'
import { routes } from '../../../routes.ts'
import { renderRule } from './render-rule.tsx'
import { readRuleRecord, ruleHref } from './rule-record.ts'

/** Whether the end is still there to be asked about: not over yet, and the customer in use. */
function isEndable(customer: Customer, plan: RecurrencePlan): boolean {
  return plan.ended === null && !customer.archived
}

/** _Ukončit pravidlo opakování?_ over the page of the rule (`4f`). */
export const askEndRule = createAction(routes.customers.recurrence.askEnd, {
  middleware: [requireMember()],
  async handler(context) {
    let record = await readRuleRecord(context.get(Repository), context.params)
    if (record instanceof Response) return record

    return isEndable(record.customer, record.plan)
      ? renderRule(context, record, 'end')
      : redirect(ruleHref(record.plan), 303)
  },
})

/** Ends the rule for good and comes back to its page, which says so beside its name. */
export const endRule = createAction(routes.customers.recurrence.end, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let record = await readRuleRecord(repository, context.params)
    if (record instanceof Response) return record

    let { customer, plan } = record
    if (isEndable(customer, plan)) {
      await repository.endRecurrence(plan.id, authorOf(context.auth.identity))
    }
    return redirect(ruleHref(plan), 303)
  },
})
