import { redirect } from 'remix/response/redirect'

import type { InvoiceRepository } from '../../../data/invoice-repository.ts'
import type { RecurrencePlan } from '../../../domain/recurrence.ts'
import { routes } from '../../../routes.ts'
import { customerNotFound } from '../customer-not-found.ts'
import { type CustomerRecord, readCustomerRecord } from '../customer-record.ts'

/** A standing order with the customer it belongs to and everything that is theirs. */
export type RuleRecord = CustomerRecord & { plan: RecurrencePlan }

export function ruleHref({ customerId, id }: Pick<RecurrencePlan, 'customerId' | 'id'>): string {
  return routes.customers.recurrence.rule.href({ id: customerId, planId: id })
}

/** The rule an address names, or the answer to one that names none: the list of the customer's rules. */
export async function readRuleRecord(
  repository: InvoiceRepository,
  { id, planId }: { id: string; planId: string },
): Promise<Response | RuleRecord> {
  let record = await readCustomerRecord(repository, id)
  if (record === null) return customerNotFound()

  let plan = record.plans.find((candidate) => candidate.id === planId)
  if (plan === undefined) {
    return redirect(routes.customers.recurrence.index.href({ id }), 303)
  }
  return { ...record, plan }
}
