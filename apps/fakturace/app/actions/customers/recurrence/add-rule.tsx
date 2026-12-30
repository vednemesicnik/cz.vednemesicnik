import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import { today } from '../../../domain/dates.ts'
import type { Invoice } from '../../../domain/invoice.ts'
import { authorOf } from '../../../domain/person.ts'
import { startingUnit } from '../../../domain/public/units.ts'
import {
  emptyRecurrenceFormValues,
  noRecurrenceErrors,
  readRecurrenceForm,
  recurrenceFormValuesFromInvoice,
  validateRecurrenceForm,
} from '../../../domain/recurrence-form.ts'
import { requireMember } from '../../../middleware/member.server.tsx'
import { Repository } from '../../../middleware/repository.server.ts'
import { routes } from '../../../routes.ts'
import { customerNotFound } from '../customer-not-found.ts'
import { readCustomerRecord } from '../customer-record.ts'
import { RuleFormPage } from './rule-form.tsx'
import { applyItemIntent } from './rule-item-intent.ts'
import { ruleHref } from './rule-record.ts'
import { findSource } from './rule-sources.ts'

/** The form of a rule whose first invoice does not exist yet, empty (`1h`). */
export const showBlankRule = createAction(routes.customers.recurrence.blank, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let customer = await repository.getCustomer(context.params.id)
    if (customer === null) return customerNotFound()
    if (customer.archived) return toRules(customer.id)

    let { units } = await repository.getSettings()
    return context.render(
      <RuleFormPage
        customer={customer}
        editor={context.auth.identity}
        errors={noRecurrenceErrors()}
        plan={null}
        source={null}
        today={today()}
        units={units}
        values={emptyRecurrenceFormValues(startingUnit(units))}
      />,
    )
  },
})

/** The form filled in from one of the customer's invoices. Nothing ties the two together afterwards. */
export const showRuleFromInvoice = createAction(routes.customers.recurrence.fromInvoice, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let record = await readCustomerRecord(repository, context.params.id)
    if (record === null) return customerNotFound()

    let { customer, invoices } = record
    if (customer.archived) return toRules(customer.id)

    let source = findSource(invoices, context.params.invoiceId)
    if (source === null) {
      return redirect(routes.customers.recurrence.new.href({ id: customer.id }), 303)
    }

    let { units } = await repository.getSettings()
    return context.render(
      <RuleFormPage
        customer={customer}
        editor={context.auth.identity}
        errors={noRecurrenceErrors()}
        plan={null}
        source={source}
        today={today()}
        units={units}
        values={recurrenceFormValuesFromInvoice(source)}
      />,
    )
  },
})

/** Saves a new rule and leads to its page. */
export const createRule = createAction(routes.customers.recurrence.create, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let record = await readCustomerRecord(repository, context.params.id)
    if (record === null) return customerNotFound()

    let { customer, invoices } = record
    if (customer.archived) return toRules(customer.id)

    let { units } = await repository.getSettings()
    let values = readRecurrenceForm(context.formData)
    let source: Invoice | null = findSource(invoices, String(context.formData.get('from') ?? ''))
    let changed = applyItemIntent(String(context.formData.get('intent') ?? ''), values, units)
    let result = changed === null ? validateRecurrenceForm(values) : null

    if (result?.ok === true) {
      let plan = await repository.createRecurrencePlan(
        customer.id,
        result.draft,
        authorOf(context.auth.identity),
      )
      return redirect(ruleHref(plan), 303)
    }

    return context.render(
      <RuleFormPage
        customer={customer}
        editor={context.auth.identity}
        errors={result?.errors ?? noRecurrenceErrors()}
        plan={null}
        source={source}
        today={today()}
        units={units}
        values={changed ?? values}
      />,
      { status: result === null ? 200 : 400 },
    )
  },
})

function toRules(id: string): Response {
  return redirect(routes.customers.recurrence.index.href({ id }), 303)
}
