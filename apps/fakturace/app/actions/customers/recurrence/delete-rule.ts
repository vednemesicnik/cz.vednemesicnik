import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import { isRepositoryError } from '../../../data/invoice-repository.ts'
import { requireMember } from '../../../middleware/member.server.tsx'
import { Repository } from '../../../middleware/repository.server.ts'
import { routes } from '../../../routes.ts'
import { renderRule } from './render-rule.tsx'
import { readRuleRecord, ruleHref } from './rule-record.ts'

/** _Smazat pravidlo opakování?_ over the page of a rule that has written nothing yet (`4f`). */
export const askDeleteRule = createAction(routes.customers.recurrence.askDelete, {
  middleware: [requireMember()],
  async handler(context) {
    let record = await readRuleRecord(context.get(Repository), context.params)
    if (record instanceof Response) return record

    return record.plan.issued === 0
      ? renderRule(context, record, 'delete')
      : redirect(ruleHref(record.plan), 303)
  },
})

/** Deletes the rule. One that wrote something meanwhile stays, and its page shows what it wrote. */
export const deleteRule = createAction(routes.customers.recurrence.delete, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let record = await readRuleRecord(repository, context.params)
    if (record instanceof Response) return record

    let { customer, plan } = record
    try {
      await repository.deleteRecurrencePlan(plan.id)
    } catch (error) {
      if (!isRepositoryError(error)) throw error
      return redirect(ruleHref(plan), 303)
    }
    flashToast(context, { message: tied`Pravidlo „${plan.name}“ smazáno`, tone: 'neutral' })
    return redirect(routes.customers.recurrence.index.href({ id: customer.id }), 303)
  },
})
