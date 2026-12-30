import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { formatDate } from '../../domain/dates.ts'
import { formatAmountWithCurrency, type Hellers } from '../../domain/public/money.ts'
import { nextIssueOn, type RecurrencePlan } from '../../domain/recurrence.ts'
import { invoices } from '../../ui/public/plurals.ts'
import { firingPlans, rules, soonestIssue } from '../../ui/recurrence-labels.ts'

/*
 * What the dialogs over a customer's _Údaje_ say about archiving and about what a deletion is
 * refused for.
 */

/**
 * What has to go first, or null when something that holds the customer can never be deleted: an
 * issued invoice, or a standing order that issued one.
 */
export function wayToDelete({
  draftCount,
  invoiceCount,
  plans,
}: {
  draftCount: number
  invoiceCount: number
  plans: readonly RecurrencePlan[]
}): string | null {
  if (draftCount < invoiceCount || plans.some((plan) => plan.issued > 0)) return null

  if (draftCount > 0 && plans.length > 0) {
    return tied`Odběratele můžete smazat, až nebude mít žádný koncept ani pravidlo opakování.`
  }
  if (draftCount > 0) {
    return tied`Po smazání ${draftCount === 1 ? 'konceptu' : 'všech konceptů'} můžete smazat i odběratele.`
  }
  return tied`Po smazání ${plans.length === 1 ? 'pravidla' : 'všech pravidel'} na záložce Opakování můžete smazat i odběratele.`
}

/** "5 faktur · nezaplaceno 16 800,00 Kč · 1 faktura po splatnosti": the list's own amount, once. */
export function invoicesHeld(count: number, outstanding: Hellers, overdueCount: number): string {
  if (outstanding === 0) return tied`${invoices(count)} · nic nezbývá k zaplacení`

  let late = overdueCount === 0 ? 'nic' : invoices(overdueCount)
  return tied`${invoices(count)} · nezaplaceno ${formatAmountWithCurrency(outstanding)} · ${late} po splatnosti`
}

/** "2 pravidla, příští vystavení 1. 8. 2026"; one alone is named, since the name says more. */
export function plansHeld(plans: readonly RecurrencePlan[], today: Temporal.PlainDate): string {
  let running = firingPlans(plans, today)
  let [first] = running
  if (first === undefined) return tied`${rules(plans.length)}, teď nic nevystavuje`

  if (plans.length === 1) {
    let on = nextIssueOn(first, today)
    let next =
      on === null ? '' : `, ${first.issued === 0 ? 'první' : 'příští'} vystavení ${formatDate(on)}`
    return tied`${rules(1)} „${first.name}“${next}`
  }

  let on = soonestIssue(running, today)
  return on === null
    ? tied`${rules(plans.length)}`
    : tied`${rules(plans.length)}, příští vystavení ${formatDate(on)}`
}

/** What the archive does; its half about the standing orders only where one is running. */
export function archiveEffect(runningCount: number): string {
  let common = tied`Na nové faktuře ho už nevyberete. Jeho faktury zůstanou a z archivu ho můžete kdykoli vrátit.`
  if (runningCount === 0) return common

  return runningCount === 1
    ? tied`${common} Pravidlo opakování se pozastaví. Po vrácení odběratele z archivu se samo nezapne.`
    : tied`${common} Pozastaví se ${rules(runningCount)} opakování. Po vrácení odběratele z archivu se sama nezapnou.`
}
