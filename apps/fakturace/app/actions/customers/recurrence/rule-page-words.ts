import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { Customer } from '../../../domain/customer.ts'
import { formatDate } from '../../../domain/dates.ts'
import type { Invoice, Settings } from '../../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../../domain/public/money.ts'
import {
  finalIssueOn,
  hasMarks,
  nextIssueOn,
  planTotal,
  type RecurrenceEnd,
  type RecurrenceOutcome,
  type RecurrencePlan,
  remainingDates,
} from '../../../domain/recurrence.ts'
import { days } from '../../../ui/public/plurals.ts'
import { periodLabel } from '../../../ui/recurrence-labels.ts'
import { capitalized } from '../capitalized.ts'
import { nextDocument } from './rule-row-words.ts'
import { issuedByRule, type RuleState } from './rule-state.ts'

/* What the page of a standing order says of it, away from the markup (`4e`, `1k`). */

export const SHORT_MONTH = tied`Pokud daný den v měsíci není, připadne termín na poslední den měsíce.`

/** What a date leaves behind, and what is left for a person then. */
export const OUTCOMES: Record<RecurrenceOutcome, { detail: string; label: string }> = {
  draft: {
    detail: tied`Koncept zkontrolujete, fakturu vystavíte a odešlete.`,
    label: 'Jen koncept',
  },
  issued: {
    detail: tied`Faktura se vystaví automaticky i s číslem a vy ji odešlete.`,
    label: 'Vystavená faktura',
  },
}

/** One figure over the page: its name, the figure and a line under it. */
export type RuleFigure = { label: string; meta: string | null; value: string }

/** When, how much and how it ends, the three things a person comes for. */
export function ruleFigures({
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
}): RuleFigure[] {
  return [
    nextFigure(plan, state, today),
    {
      label: tied`Částka za jednu fakturu`,
      meta: tied`Při dnešním nastavení odběratele`,
      value: formatAmountWithCurrency(planTotal(plan, customer.rounding)),
    },
    endFigure(plan, state, today) ?? {
      label: 'Vystavené faktury',
      meta: lastDateText(plan, state),
      value: String(issuedByRule(plan, invoices).length),
    },
  ]
}

function nextFigure(plan: RecurrencePlan, state: RuleState, today: Temporal.PlainDate): RuleFigure {
  let next = nextIssueOn(plan, today)
  if (state === 'running' && next !== null) {
    return {
      label: nextDocument(plan),
      meta: capitalized(periodLabel(plan.period)),
      value: formatDate(next),
    }
  }
  return {
    label: tied`Příští termín`,
    meta:
      state === 'paused' && next !== null
        ? tied`Po zapnutí by připadl na ${formatDate(next)}.`
        : null,
    value: 'Žádný',
  }
}

/** The last date and how many are left to it, or null for a rule without an end or past it. */
function endFigure(
  plan: RecurrencePlan,
  state: RuleState,
  today: Temporal.PlainDate,
): RuleFigure | null {
  if (state === 'ended' || state === 'exhausted') return null
  let last = finalIssueOn(plan, today)
  if (last === null || plan.end.kind === 'when-switched-off') return null

  return {
    label: tied`Poslední termín`,
    meta:
      plan.end.kind === 'on-date'
        ? tied`Podle data konce ${formatDate(plan.end.on)}`
        : leftOfCount(remainingDates(plan, today) ?? 0, plan.end.count),
    value: formatDate(last),
  }
}

/** _Zbývají 2 z 12 termínů._ */
function leftOfCount(left: number, count: number): string {
  if (count === 1) return tied`Zbývá jediný termín.`
  let verb = left >= 2 && left <= 4 ? 'Zbývají' : 'Zbývá'
  return tied`${verb} ${left} z ${count} termínů.`
}

function lastDateText(plan: RecurrencePlan, state: RuleState): string | null {
  if (plan.lastIssuedOn !== null) return tied`Poslední termín ${formatDate(plan.lastIssuedOn)}`
  return state === 'running' || state === 'paused' ? tied`První termín teprve přijde.` : null
}

/** _Bez konce_, _Po 12 termínech_, _K 31. 3. 2027_. */
export function endText(end: RecurrenceEnd): string {
  if (end.kind === 'when-switched-off') return 'Bez konce'
  if (end.kind === 'on-date') return tied`K ${formatDate(end.on)}`
  return end.count === 1 ? tied`Po 1 termínu` : tied`Po ${end.count} termínech`
}

/** _14 dní podle údajů odběratele_: the rule holds no term of its own. */
export function dueText(
  customer: Pick<Customer, 'dueDays'>,
  settings: Pick<Settings, 'invoice'>,
): string {
  return customer.dueDays === null
    ? tied`${days(settings.invoice.dueDays)} podle Nastavení`
    : tied`${days(customer.dueDays)} podle údajů odběratele`
}

/**
 * How the items are shown: as they will stand on the next invoice, or as they are written once no
 * invoice is to come. Marks that nothing shows get no sentence.
 */
export function itemsText(plan: RecurrencePlan, next: Temporal.PlainDate | null): string | null {
  let isMarked = hasMarks(plan.items)
  if (next === null) {
    return isMarked
      ? tied`Na fakturách se místo značek ve složených závorkách doplňovaly údaje podle data vystavení.`
      : null
  }

  let day = formatDate(next)
  let lead =
    plan.paused === null
      ? tied`Takto budou položky vypadat na faktuře z ${day}.`
      : tied`Pokud pravidlo teď zapnete, takto budou položky vypadat na faktuře z ${day}.`
  return isMarked ? tied`${lead} Místo značek už vidíte údaje pro tento termín.` : lead
}

/** In place of the table of invoices, while there is neither one nor a draft. */
export function noInvoicesText(
  plan: RecurrencePlan,
  state: RuleState,
  today: Temporal.PlainDate,
): string {
  let none = tied`Zatím nebyla vystavena žádná faktura.`
  let next = state === 'running' ? nextIssueOn(plan, today) : null
  if (next === null) return none
  return plan.outcome === 'draft'
    ? tied`${none} První koncept vznikne ${formatDate(next)}.`
    : tied`${none} První se vystaví ${formatDate(next)}.`
}
