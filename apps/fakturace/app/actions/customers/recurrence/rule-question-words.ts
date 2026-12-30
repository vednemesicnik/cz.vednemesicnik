import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { formatDate } from '../../../domain/dates.ts'
import type { Invoice } from '../../../domain/invoice.ts'
import { nextIssueOn, type RecurrencePlan, remainingDates } from '../../../domain/recurrence.ts'
import type { RuleState } from './rule-state.ts'

/* What the question before a standing order ends says will happen (`4f`). */

/**
 * The paragraphs of the question: what the end does to the rule, then what does not come and what
 * stays. The last date of a rule is the only thing left to say, so it takes the general sentence's
 * place.
 */
export function endConsequences({
  drafts,
  plan,
  state,
  today,
}: {
  drafts: readonly Invoice[]
  plan: RecurrencePlan
  state: RuleState
  today: Temporal.PlainDate
}): string[] {
  let next = state === 'running' ? nextIssueOn(plan, today) : null
  let left = remainingDates(plan, today)
  let isLast = next !== null && left === 1
  let first =
    next !== null && isLast
      ? nextText(plan, next)
      : tied`Podle tohoto pravidla už nevzniknou žádné další faktury ani koncepty.`
  let rest = [
    next === null || isLast ? null : left === null ? nextText(plan, next) : leftText(left, next),
    draftsText(drafts),
  ].filter((sentence) => sentence !== null)

  return [
    tied`${first} Pravidlo zůstane v seznamu mezi skončenými pravidly. Znovu ho nepůjde zapnout.`,
    ...(rest.length === 0 ? [] : [rest.join(' ')]),
  ]
}

function nextText({ outcome }: RecurrencePlan, next: Temporal.PlainDate): string {
  let day = formatDate(next)
  return outcome === 'draft'
    ? tied`Příští koncept plánovaný na ${day} už nevznikne.`
    : tied`Příští faktura plánovaná na ${day} už nevznikne.`
}

function leftText(left: number, next: Temporal.PlainDate): string {
  let which =
    left < 5
      ? tied`Odpadnou zbývající ${left} termíny.`
      : tied`Odpadne zbývajících ${left} termínů.`
  return tied`${which} Nejbližší měl být ${formatDate(next)}.`
}

function draftsText(drafts: readonly Invoice[]): string | null {
  let [only] = drafts
  if (only === undefined) return null
  if (drafts.length === 1) return tied`Koncept z ${formatDate(only.issueDate)} zůstane zachovaný.`
  return drafts.length < 5
    ? tied`Všechny ${drafts.length} koncepty zůstanou zachované.`
    : tied`Všech ${drafts.length} konceptů zůstane zachovaných.`
}
