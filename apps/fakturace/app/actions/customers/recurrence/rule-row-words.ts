import type { StatusTone } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { Customer } from '../../../domain/customer.ts'
import { dayOf, formatDate } from '../../../domain/dates.ts'
import type { Invoice } from '../../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../../domain/public/money.ts'
import { nextIssueOn, planTotal, type RecurrencePlan } from '../../../domain/recurrence.ts'
import { drafts as draftCount, invoices as invoiceCount } from '../../../ui/public/plurals.ts'
import { periodLabel } from '../../../ui/recurrence-labels.ts'
import { issuedByRule, type RuleState, type RuleWaiting } from './rule-state.ts'

/* What a row of the list says of a standing order (`1z`). */

/** _Příští faktura_, _První koncept_: what the next date brings, and whether it is the first one. */
export function nextDocument(plan: RecurrencePlan): string {
  let which = plan.lastIssuedOn === null ? 'První' : 'Příští'
  return `${which} ${plan.outcome === 'draft' ? 'koncept' : 'faktura'}`
}

/** _Poslední faktura 1. 3. 2026_, or the last date where no invoice came of the rule. */
export function lastDocument(
  plan: RecurrencePlan,
  invoices: readonly Invoice[],
): { day: Temporal.PlainDate; label: string } | null {
  let [newest] = issuedByRule(plan, invoices)
    .map((invoice) => invoice.issueDate)
    .toSorted(Temporal.PlainDate.compare)
    .reverse()
  if (newest !== undefined) return { day: newest, label: 'Poslední faktura' }
  return plan.lastIssuedOn === null ? null : { day: plan.lastIssuedOn, label: 'Poslední termín' }
}

/** _Příští faktura 1. 8. 2026 · 8 400,00 Kč · měsíčně_. */
export function ruleFacts({
  customer,
  invoices,
  plan,
  state,
  today,
}: {
  customer: Pick<Customer, 'rounding'>
  invoices: readonly Invoice[]
  plan: RecurrencePlan
  state: RuleState
  today: Temporal.PlainDate
}): string {
  let parts = [
    whenText(plan, invoices, state, today),
    formatAmountWithCurrency(planTotal(plan, customer.rounding)),
    periodLabel(plan.period),
  ]
  return parts.filter((part) => part !== null).join(' · ')
}

function whenText(
  plan: RecurrencePlan,
  invoices: readonly Invoice[],
  state: RuleState,
  today: Temporal.PlainDate,
): string | null {
  if (plan.ended !== null) return tied`Ukončeno k ${formatDate(dayOf(plan.ended.at))}`
  if (state === 'exhausted') {
    let last = lastDocument(plan, invoices)
    return last === null ? null : `${last.label} ${formatDate(last.day)}`
  }
  if (plan.paused !== null) return tied`Pozastaveno od ${formatDate(dayOf(plan.paused.at))}`

  let next = nextIssueOn(plan, today)
  return next === null ? null : `${nextDocument(plan)} ${formatDate(next)}`
}

/** The sentence under the facts, or null when nothing of the rule waits for a person. */
export function waitingText({ drafts, unsent }: RuleWaiting): string | null {
  let [oldest] = drafts
  if (oldest === undefined) return unsentText(unsent)
  if (unsent.length > 0) {
    return tied`${draftCount(drafts.length)} · ${invoiceCount(unsent.length)} k odeslání`
  }

  let day = formatDate(oldest.invoice.issueDate)
  let isWanted = drafts.every((draft) => draft.isWanted)
  if (drafts.length === 1) {
    return isWanted
      ? tied`Koncept z ${day} čeká na kontrolu.`
      : tied`Místo faktury z ${day} zůstal koncept.`
  }

  let isFew = drafts.length < 5
  let count = draftCount(drafts.length)
  return isWanted
    ? tied`Na kontrolu ${isFew ? 'čekají' : 'čeká'} ${count}. Nejstarší je z ${day}.`
    : tied`Místo faktur ${isFew ? 'zůstaly' : 'zůstalo'} ${count}. Nejstarší je z ${day}.`
}

function unsentText(unsent: readonly Invoice[]): string | null {
  let [only] = unsent
  if (only === undefined) return null
  if (unsent.length === 1) return tied`Faktura ${only.number ?? ''} čeká na odeslání.`
  return tied`Na odeslání ${unsent.length < 5 ? 'čekají' : 'čeká'} ${invoiceCount(unsent.length)}.`
}

export type RuleTag = { label: string; tone: StatusTone }

/** A rule that issues nothing says why, before what waits for a person; one that runs well has no tag. */
export function ruleTag(state: RuleState, waiting: RuleWaiting): RuleTag | null {
  if (state !== 'running') return STATE_TAGS[state]

  let labels = new Set([
    ...waiting.drafts.map((draft) => (draft.isWanted ? 'Ke kontrole' : 'K vystavení')),
    ...waiting.unsent.map(() => 'K odeslání'),
  ])
  let [label] = labels
  if (label === undefined) return null
  return { label: labels.size > 1 ? 'K vyřízení' : label, tone: 'waiting' }
}

/** The tags of the three states in which a rule issues nothing. */
export const STATE_TAGS: Record<Exclude<RuleState, 'running'>, RuleTag> = {
  ended: { label: 'Ukončeno', tone: 'neutral' },
  exhausted: { label: 'Vyčerpáno', tone: 'neutral' },
  paused: { label: 'Pozastaveno', tone: 'waiting' },
}
