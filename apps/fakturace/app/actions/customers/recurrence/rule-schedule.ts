import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { formatDate, parseIsoDate } from '../../../domain/dates.ts'
import {
  readSchedule,
  type RecurrenceFormValues,
  type RecurrenceSchedule,
  validateRecurrenceForm,
} from '../../../domain/recurrence-form.ts'
import {
  finalIssueOn,
  markValues,
  type RecurrenceOutcome,
  type RecurrencePlan,
  rescheduled,
  upcomingIssueDates,
} from '../../../domain/recurrence.ts'
import { periodLabel } from '../../../ui/recurrence-labels.ts'
import type { RuleSchedule, ScheduleCallout } from './public/rule-schedule-change.ts'
import { nextDocument } from './rule-row-words.ts'
import { ruleState } from './rule-state.ts'

/* What the band over the form's buttons says will happen once the rule is saved (`1h`, `1i`). */

/**
 * The band and the date the marks are shown for, read off what the form holds.
 *
 * @param saved The rule being edited, whose dates already past count; null for a new one.
 */
export function ruleSchedule(
  values: RecurrenceFormValues,
  saved: RecurrencePlan | null,
  today: Temporal.PlainDate,
): RuleSchedule {
  let schedule = readSchedule(values)
  if (schedule === null) {
    return {
      callout: {
        isWarning: false,
        sentences: [missingText(values)],
        title: tied`Termíny zatím nelze určit`,
      },
      sample: null,
    }
  }

  let plan = drawnPlan(schedule, values.outcome === 'draft' ? 'draft' : 'issued', saved, today)
  let [next, ...later] = upcomingIssueDates(plan, today, 3)
  if (next === undefined) return { callout: nothingComes(plan, today), sample: null }

  return {
    callout: comes({ later, next, plan, saved, today }),
    sample: { day: formatDate(next), marks: markValues(next, plan) },
  }
}

/** The one thing the dates still wait for, in the words the form refuses it with. */
function missingText(values: RecurrenceFormValues): string {
  let result = validateRecurrenceForm(values)
  let errors = result.ok ? { items: [] } : result.errors
  if (errors.period !== undefined && errors.startsOn !== undefined) {
    return tied`Vyberte četnost a zadejte datum prvního vystavení.`
  }
  if (errors.period !== undefined) return tied`Vyberte četnost.`
  if (errors.startsOn !== undefined) return tied`Zadejte datum prvního vystavení.`
  return errors.endCount ?? errors.endOn ?? ''
}

/** The rule as it would be saved now. Its items and its name decide no date. */
function drawnPlan(
  schedule: RecurrenceSchedule,
  outcome: RecurrenceOutcome,
  saved: RecurrencePlan | null,
  today: Temporal.PlainDate,
): RecurrencePlan {
  return {
    created: null,
    customerId: '',
    ended: null,
    id: '',
    issued: 0,
    items: [],
    lastIssuedOn: null,
    name: '',
    orderNumber: '',
    owesFrom: today,
    paused: null,
    updated: null,
    waitingSince: null,
    ...saved,
    ...schedule,
    ...(saved === null ? {} : rescheduled(saved, schedule, today)),
    outcome,
  }
}

function nothingComes(plan: RecurrencePlan, today: Temporal.PlainDate): ScheduleCallout {
  let { end, issued, outcome } = plan
  let sentence: string | null = null
  if (end.kind === 'on-date' && Temporal.PlainDate.compare(end.on, today) < 0) {
    sentence = tied`Datum konce ${formatDate(end.on)} už uplynulo.`
  } else if (end.kind === 'after-count' && issued === end.count) {
    sentence = countPast(end.count)
  }

  return {
    isWarning: true,
    sentences: sentence === null ? [] : [sentence],
    title:
      outcome === 'draft' ? tied`Další koncept už nevznikne` : tied`Další faktura už nevznikne`,
  }
}

function countPast(count: number): string {
  if (count === 1) return tied`Jediný termín už proběhl.`
  let verb = count < 5 ? 'Proběhly' : 'Proběhlo'
  return tied`${verb} ${count} z ${count} termínů.`
}

function comes({
  later,
  next,
  plan,
  saved,
  today,
}: {
  later: readonly Temporal.PlainDate[]
  next: Temporal.PlainDate
  plan: RecurrencePlan
  saved: RecurrencePlan | null
  today: Temporal.PlainDate
}): ScheduleCallout {
  if (saved !== null && saved.paused !== null) {
    return {
      isWarning: false,
      sentences: [tied`Pokud ho teď zapnete, příští termín připadne na ${formatDate(next)}.`],
      title: tied`Pravidlo zůstane pozastavené`,
    }
  }

  let isDraft = plan.outcome === 'draft'
  let document = `${nextDocument(plan)} ${formatDate(next)}`
  let laterDates = laterText(next, later, finalIssueOn(plan, today))

  if (saved !== null) {
    let isRunAgain = ruleState(saved, today) === 'exhausted' && !isDraft
    return {
      isWarning: false,
      sentences: [
        ...laterDates,
        ...(isRunAgain
          ? [
              tied`Po uložení se faktury začnou znovu vystavovat.`,
              tied`Za vynechané termíny se zpětně nevystaví.`,
            ]
          : [
              isDraft
                ? tied`Změny se projeví až od tohoto konceptu.`
                : tied`Změny se projeví až od této faktury.`,
              tied`Vystavené faktury ani stávající koncepty se nezmění.`,
            ]),
      ],
      title: tied`${document}`,
    }
  }

  let left = isDraft
    ? [tied`Každý koncept zkontrolujete, fakturu vystavíte a odešlete.`]
    : [tied`Faktury se začnou vystavovat až po uložení pravidla a každou odešlete sami.`]
  if (Temporal.PlainDate.compare(plan.startsOn, today) < 0) {
    return {
      isWarning: false,
      sentences: [
        tied`Zadaný začátek ${formatDate(plan.startsOn)} už je v minulosti.`,
        tied`Za vynechané termíny se faktury zpětně nevystaví.`,
        ...(isDraft ? left : []),
      ],
      title: tied`${document}`,
    }
  }
  return {
    isWarning: false,
    sentences: [...laterDates, ...left],
    title: tied`${document} · ${periodLabel(plan.period)}`,
  }
}

/** The two dates after the next one and the last of all, each named once. */
function laterText(
  next: Temporal.PlainDate,
  later: readonly Temporal.PlainDate[],
  last: Temporal.PlainDate | null,
): string[] {
  let [second, third] = later
  if (second === undefined) return []
  if (third === undefined) return [endSentence(tied`Další termín je ${shortDate(second, next)}`)]

  let dates = tied`Další termíny jsou ${shortDate(second, next)} a ${shortDate(third, second)}`
  return last === null || last.equals(third)
    ? [endSentence(dates)]
    : [tied`${dates}, poslední je ${formatDate(last)}.`]
}

/** A date without its year ends in a full stop of its own. */
function endSentence(text: string): string {
  return text.endsWith('.') ? text : `${text}.`
}

/** The day and the month, with the year where it is another one than the date before. */
function shortDate(date: Temporal.PlainDate, before: Temporal.PlainDate): string {
  return date.year === before.year ? tied`${date.day}. ${date.month}.` : formatDate(date)
}

/** What the browser asks for while the form is being filled in: the fields the dates hang on. */
export function scheduleValues(query: URLSearchParams): RecurrenceFormValues {
  let read = (name: string) => query.get(name)?.trim() ?? ''
  return {
    endCount: read('end.count'),
    endKind: read('end.kind'),
    endOn: read('end.on'),
    items: [],
    name: '',
    orderNumber: '',
    outcome: read('outcome'),
    period: read('period'),
    startsOn: parseIsoDate(read('startsOn')) === null ? '' : read('startsOn'),
  }
}
