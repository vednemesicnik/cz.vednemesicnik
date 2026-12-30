import { formatDate } from '../domain/dates.ts'
import { formatAmountWithCurrency } from '../domain/public/money.ts'
import type { RecurrenceSchedule } from '../domain/recurrence-form.ts'
import type { RecurrencePlan, RecurrencePeriod } from '../domain/recurrence.ts'
import {
  finalIssueOn,
  monthLabel,
  nextIssueOn,
  periodLabel as billedPeriodLabel,
  quarterLabel,
  remainingIssues,
} from '../domain/recurrence.ts'

/**
 * The sentences the recurrence screens are made of, away from the markup that shows them.
 *
 * The same split `invoice-actions.ts` makes and for the same reason: this is where the
 * decisions live — which of three words a plan is in, whether a band says "žádné" or a
 * date — and decisions want tests. What is left in the `.tsx` is layout.
 */

const PERIOD_LABELS: Record<RecurrencePeriod, string> = {
  'half-yearly': 'pololetně',
  monthly: 'měsíčně',
  quarterly: 'čtvrtletně',
  yearly: 'ročně',
}

export function periodLabel(period: RecurrencePeriod): string {
  return PERIOD_LABELS[period]
}

/** One line of the mark legend: the mark, and what it will actually become. */
export type MarkExample = {
  description: string
  name: string
}

/** The four marks, in the design's order. The vocabulary is closed and this is it. */
const MARK_NAMES = ['mesic', 'rok', 'ctvrtleti', 'obdobi']

const MARK_MEANINGS: Record<string, string> = {
  ctvrtleti: 'čtvrtletí vystavení',
  mesic: 'měsíc vystavení, v 1. pádu',
  obdobi: 'celý fakturovaný interval',
  rok: 'rok vystavení',
}

/**
 * The legend under the mark buttons: what each one turns into on `on`.
 *
 * A promise about output, so it has to be computed from the rule's own first issue rather
 * than from a date somebody picked while drawing the screen. A quarterly rule starting
 * 5. 9. bills September to November, and a legend insisting `{obdobi}` means
 * "1.–31. 8. 2026" would be telling it something false about itself.
 *
 * With no schedule yet — the state a rule is in before the period and the first issue are
 * answered — there is nothing to compute from, and the marks are described rather than
 * demonstrated. Inventing a month to show would be inventing the schedule.
 */
export function markExamples(
  on: Temporal.PlainDate | null,
  period: RecurrencePeriod | null,
): MarkExample[] {
  if (on === null || period === null) {
    return MARK_NAMES.map((name) => ({ description: MARK_MEANINGS[name] ?? '', name }))
  }

  let shown: Record<string, string> = {
    ctvrtleti: quarterLabel(on),
    mesic: monthLabel(on),
    obdobi: billedPeriodLabel(on, period),
    rok: String(on.year),
  }

  return MARK_NAMES.map((name) => ({
    // The design shows the value alone where it speaks for itself, and the value with its
    // meaning where it does not — "2026" needs no gloss, "srpen" does.
    description:
      name === 'rok' || name === 'ctvrtleti'
        ? (shown[name] ?? '')
        : `${shown[name] ?? ''} · ${MARK_MEANINGS[name] ?? ''}`,
    name,
  }))
}

/** Czech counts rules three ways, like everything else in this app. */
export function rules(count: number): string {
  if (count === 1) return '1 pravidlo'
  if (count < 5) return `${count} pravidla`
  return `${count} pravidel`
}

/**
 * The one word a plan is in, or null while it is simply running.
 *
 * Ended beats paused: a plan somebody switched off and then stopped for good is over, and
 * calling it "pozastaveno" would invite an attempt to switch it back on. *Vyčerpáno* is
 * the third, and it is derived rather than stored — the count ran out or the end date
 * passed, and neither leaves a mark of its own.
 */
export function planState(plan: RecurrencePlan, today: Temporal.PlainDate): string | null {
  if (plan.ended !== null) return 'Ukončeno'
  if (plan.paused !== null) return 'Pozastaveno'
  if (nextIssueOn(plan, today) === null) return 'Vyčerpáno'
  return null
}

/** What the plan bills each time, before anything the marks add. */
export function planTotal(plan: RecurrencePlan): number {
  return plan.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
}

/** The panel row's second line: the rhythm, the anchor and the money. */
export function describePlan(plan: RecurrencePlan): string {
  return [
    `${periodLabel(plan.period)} od ${formatDate(plan.startsOn)}`,
    formatAmountWithCurrency(planTotal(plan)),
  ].join(' · ')
}

/**
 * How the plan stops, spelled out.
 *
 * The countdown only belongs to the counting ending — "zbývá 9 z 12" against a plan that
 * ends in March would be answering a question nobody asked.
 */
export function describeEnd(plan: RecurrencePlan, today: Temporal.PlainDate): string {
  if (plan.end.kind === 'when-switched-off') return 'Bez konce'
  if (plan.end.kind === 'on-date') return `K datu ${formatDate(plan.end.on)}`

  let remaining = remainingIssues(plan)
  let last = finalIssueOn(plan, today)

  return [
    `Po ${plan.end.count} fakturách`,
    remaining === null ? null : `zbývá ${remaining}`,
    last === null ? null : `poslední ${formatDate(last)}`,
  ]
    .filter((part) => part !== null)
    .join(' · ')
}

/**
 * The rule as the editor's answers currently describe it, so the dates under them are a
 * reading of those answers rather than of what was last saved.
 *
 * The design's whole argument for one screen is that every figure has a control above it —
 * *"každé číslo, které se dole vypisuje […] má nad sebou ovladač, který ho určuje"* — and
 * a countdown showing yesterday's period would break exactly that promise.
 *
 * What comes from the store and not the form is the history: how many invoices the rule has
 * already written, the date it last fired on, and whether somebody switched it off. Those
 * decide how many are left, and a form cannot be allowed to move them.
 *
 * The lines are left empty because nothing here reads them: dates and countdowns come from
 * the schedule, and the money is the items table's own business.
 */
export function previewPlan(
  schedule: RecurrenceSchedule,
  saved: RecurrencePlan | null,
): RecurrencePlan {
  return {
    ...schedule,
    created: saved?.created ?? null,
    customerId: saved?.customerId ?? '',
    ended: saved?.ended ?? null,
    id: saved?.id ?? '',
    issued: saved?.issued ?? 0,
    items: [],
    lastIssuedOn: saved?.lastIssuedOn ?? null,
    name: saved?.name ?? '',
    orderNumber: saved?.orderNumber ?? '',
    outcome: saved?.outcome ?? 'issued',
    owesFrom: saved?.owesFrom ?? null,
    paused: saved?.paused ?? null,
    updated: saved?.updated ?? null,
    waitingSince: null,
  }
}

/**
 * The rules that are actually going to write something.
 *
 * Three ways a rule can be on the customer and still write nothing: somebody paused it,
 * somebody ended it, or it ran out of dates. All three matter to anything that warns about
 * what an edit will reach — a promise about "the nearest issue" of a plan that has no
 * nearest issue is a promise about nothing.
 */
export function firingPlans(
  plans: readonly RecurrencePlan[],
  today: Temporal.PlainDate,
): RecurrencePlan[] {
  return plans.filter(
    (plan) => plan.paused === null && plan.ended === null && nextIssueOn(plan, today) !== null,
  )
}

/** The plans that would write something once somebody switches them on: neither ended nor run out. */
export function resumablePlans(
  plans: readonly RecurrencePlan[],
  today: Temporal.PlainDate,
): RecurrencePlan[] {
  return plans.filter((plan) => plan.ended === null && nextIssueOn(plan, today) !== null)
}

/** The soonest day any of these plans will fire, ignoring the ones that will not. */
export function soonestIssue(
  plans: readonly RecurrencePlan[],
  today: Temporal.PlainDate,
): Temporal.PlainDate | null {
  let dates = firingPlans(plans, today).flatMap((plan) => {
    let next = nextIssueOn(plan, today)
    return next === null ? [] : [next]
  })

  return dates.toSorted(Temporal.PlainDate.compare)[0] ?? null
}

/**
 * The line under the recurrence heading: how many rules, and when the next one fires.
 *
 * A literal date, never "přibližně" — the scheduler runs inside this application, so it
 * knows exactly, and hedging would only send somebody to go and check.
 */
export function summariseRecurrence(
  plans: readonly RecurrencePlan[],
  today: Temporal.PlainDate,
): string {
  if (plans.length === 0) return 'zatím bez pravidla'

  let soonest = soonestIssue(plans, today)

  return [
    rules(plans.length),
    soonest === null ? 'nic se nechystá' : `nejbližší vystavení ${formatDate(soonest)}`,
  ].join(' · ')
}
