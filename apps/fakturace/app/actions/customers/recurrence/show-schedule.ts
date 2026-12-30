import { createAction } from 'remix/router'

import { today } from '../../../domain/dates.ts'
import { requireMember } from '../../../middleware/member.server.tsx'
import { Repository } from '../../../middleware/repository.server.ts'
import { routes } from '../../../routes.ts'
import { ruleSchedule, scheduleValues } from './rule-schedule.ts'

/**
 * What the form's band says for the fields in the query, as JSON. `plan` names the rule being edited;
 * without one the rule is new.
 */
export const showSchedule = createAction(routes.customers.recurrence.schedule, {
  middleware: [requireMember()],
  async handler(context) {
    let { searchParams } = context.url
    let planId = searchParams.get('plan')
    let plans =
      planId === null
        ? []
        : await context.get(Repository).listCustomerRecurrencePlans(context.params.id)
    let saved = plans.find((plan) => plan.id === planId) ?? null
    if (planId !== null && saved === null) return new Response(null, { status: 404 })

    return Response.json(ruleSchedule(scheduleValues(searchParams), saved, today()), {
      headers: { 'Cache-Control': 'no-store' },
    })
  },
})
