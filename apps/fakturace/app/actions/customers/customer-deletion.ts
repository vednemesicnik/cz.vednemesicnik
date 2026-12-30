import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { formatAmountWithCurrency, type Hellers } from '../../domain/public/money.ts'
import type { RecurrencePlan } from '../../domain/recurrence.ts'
import { invoices } from '../../ui/public/plurals.ts'
import { rules } from '../../ui/recurrence-labels.ts'
import { nextInvoiceText } from './next-invoice-text.ts'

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

  let drafts = draftCount === 1 ? 'koncept' : 'všechny koncepty'
  let rulesOnTab = `Na záložce Opakování smažte ${plans.length === 1 ? 'pravidlo' : 'všechna pravidla'}.`
  let then = 'Pak můžete smazat i odběratele.'

  if (plans.length === 0) return tied`Nejdřív smažte ${drafts}. ${then}`
  return draftCount === 0
    ? tied`${rulesOnTab} ${then}`
    : tied`Smažte ${drafts}. ${rulesOnTab} ${then}`
}

/** "5 faktur · nezaplaceno 16 800,00 Kč · 1 faktura po splatnosti": the list's own amount, once. */
export function invoicesHeld(count: number, outstanding: Hellers, overdueCount: number): string {
  if (outstanding === 0)
    return tied`${invoices(count)} · k úhradě zbývá ${formatAmountWithCurrency(0)}`

  let late = overdueCount === 0 ? 'žádná faktura' : invoices(overdueCount)
  return tied`${invoices(count)} · nezaplaceno ${formatAmountWithCurrency(outstanding)} · ${late} po splatnosti`
}

/** "2 pravidla · další faktura se vystaví 1. 8. 2026"; one alone is named, since the name says more. */
export function plansHeld(plans: readonly RecurrencePlan[], today: Temporal.PlainDate): string {
  let [only] = plans
  let which = plans.length === 1 && only !== undefined ? ` „${only.name}“` : ''
  let next = nextInvoiceText(plans, today) ?? 'další vystavení faktury není naplánované'
  return tied`${rules(plans.length)}${which} · ${next}`
}

/** What the archive does; its half about the standing orders only where one is running. */
export function archiveEffect(runningCount: number): string {
  let common = tied`Dokud je odběratel v archivu, nemůžete ho vybrat na nové faktuře. Jeho faktury zůstanou v aplikaci. Odběratele můžete kdykoli vrátit z archivu.`
  if (runningCount === 0) return common
  if (runningCount === 1) {
    return tied`${common} Pravidlo opakování se pozastaví. Po vrácení odběratele se samo nezapne.`
  }
  return runningCount < 5
    ? tied`${common} Pozastaví se ${rules(runningCount)} opakování. Po vrácení odběratele se sama nezapnou.`
    : tied`${common} Pozastaví se ${rules(runningCount)} opakování. Po vrácení odběratele se žádné z nich samo nezapne.`
}
