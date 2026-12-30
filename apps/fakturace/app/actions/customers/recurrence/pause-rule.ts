import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import { today } from '../../../domain/dates.ts'
import { authorOf } from '../../../domain/person.ts'
import { requireMember } from '../../../middleware/member.server.tsx'
import { Repository } from '../../../middleware/repository.server.ts'
import { routes } from '../../../routes.ts'
import { readRuleRecord, ruleHref } from './rule-record.ts'
import { ruleState } from './rule-state.ts'

/*
 * Pausing and switching on ask nothing, since each undoes the other, and the page they come back to
 * shows what came of it. A press on a page that is out of date changes nothing.
 */

export const pauseRule = createAction(routes.customers.recurrence.pause, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let record = await readRuleRecord(repository, context.params)
    if (record instanceof Response) return record

    let { plan } = record
    if (ruleState(plan, today()) === 'running') {
      await repository.pauseRecurrence(plan.id, authorOf(context.auth.identity))
    }
    return redirect(ruleHref(plan), 303)
  },
})

export const resumeRule = createAction(routes.customers.recurrence.resume, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let record = await readRuleRecord(repository, context.params)
    if (record instanceof Response) return record

    let { customer, plan } = record
    if (!customer.archived && ruleState(plan, today()) === 'paused') {
      await repository.resumeRecurrence(plan.id, authorOf(context.auth.identity))
    }
    return redirect(ruleHref(plan), 303)
  },
})
