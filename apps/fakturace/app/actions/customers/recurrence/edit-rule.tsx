import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import { today } from '../../../domain/dates.ts'
import { authorOf } from '../../../domain/person.ts'
import {
  noRecurrenceErrors,
  readRecurrenceForm,
  toRecurrenceFormValues,
  validateRecurrenceForm,
} from '../../../domain/recurrence-form.ts'
import { requireMember } from '../../../middleware/member.server.tsx'
import { Repository } from '../../../middleware/repository.server.ts'
import { routes } from '../../../routes.ts'
import { RuleFormPage } from './rule-form.tsx'
import { applyItemIntent } from './rule-item-intent.ts'
import { readRuleRecord, ruleHref, type RuleRecord } from './rule-record.ts'

/** An ended rule is only read, and so is every rule of a customer in the archive. */
function isEditable({ customer, plan }: RuleRecord): boolean {
  return plan.ended === null && !customer.archived
}

/** _Upravit pravidlo opakování_ (`1i`). */
export const showRuleForm = createAction(routes.customers.recurrence.edit, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let record = await readRuleRecord(repository, context.params)
    if (record instanceof Response) return record

    let { customer, plan } = record
    if (!isEditable(record)) return redirect(ruleHref(plan), 303)

    let { units } = await repository.getSettings()
    return context.render(
      <RuleFormPage
        customer={customer}
        editor={context.auth.identity}
        errors={noRecurrenceErrors()}
        plan={plan}
        source={null}
        today={today()}
        units={units}
        values={toRecurrenceFormValues(plan)}
      />,
    )
  },
})

/** Saves the rule. One that somebody ended meanwhile stays as it ended, and its page says so. */
export const updateRule = createAction(routes.customers.recurrence.update, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let record = await readRuleRecord(repository, context.params)
    if (record instanceof Response) return record

    let { customer, plan } = record
    if (!isEditable(record)) return redirect(ruleHref(plan), 303)

    let { units } = await repository.getSettings()
    let values = readRecurrenceForm(context.formData)
    let changed = applyItemIntent(String(context.formData.get('intent') ?? ''), values, units)
    let result = changed === null ? validateRecurrenceForm(values) : null

    if (result?.ok === true) {
      await repository.updateRecurrencePlan(plan.id, result.draft, authorOf(context.auth.identity))
      return redirect(ruleHref(plan), 303)
    }

    return context.render(
      <RuleFormPage
        customer={customer}
        editor={context.auth.identity}
        errors={result?.errors ?? noRecurrenceErrors()}
        plan={plan}
        source={null}
        today={today()}
        units={units}
        values={changed ?? values}
      />,
      { status: result === null ? 200 : 400 },
    )
  },
})
