import type { CustomerId } from './customer.ts'
import type { InvoiceItem } from './invoice.ts'
import type { Hellers, Rounding } from './public/money.ts'
import { lineTotal, roundTotal } from './public/money.ts'
import { hasMark, type MarkValues } from './public/recurrence-marks.ts'
import { fillTemplate } from './public/template.ts'
import { type Author, namedAuthor, type PersonAuthor } from './person.ts'

/**
 * A standing order to invoice a customer again and again.
 *
 * ## Why this hangs off the customer rather than off an invoice
 *
 * The design puts it on the customer's page, `1z` (40 Odběratel - opakování), and the reason it
 * gives is the one that decides the model:
 * *"Opakování patří k odběrateli, ne k faktuře. Faktura je výsledek pravidla, ne jeho
 * nositel — kopie loňské faktury by se s pravidlem rozešla při první změně ceny, a nikdo
 * by nevěděl, která z nich platí."* So the prices live here and the invoice is what comes
 * out of them; the plan is never derived by copying the last document.
 *
 * ## Switched off is a state, not a deletion
 *
 * *"Pozastavení není mazání: plán zůstane i s datem, kdy ho kdo vypnul, protože otázka
 * 'proč přestaly chodit faktury' přichází vždycky až za tři měsíce."* That question is
 * asked months later by somebody who was not in the room, which is why `paused` carries
 * a name and a timestamp instead of being a boolean.
 */

/** The most dates a plan may be set to end after: three digits, over eighty years of a monthly one. */
export const MOST_ISSUES = 999

/* A monthly plan of a hundred years, past any end somebody would set. It bounds the work a plan can
   ask for, since its dates are listed one by one. */
const FURTHEST_ISSUES = 1200

/**
 * How often the plan fires.
 *
 * Half-yearly earns its place from the association's own paperwork: the design's sample
 * customer carries the note *"Fakturovat vždy po skončení pololetí."* and a rule reading
 * *"pololetně"*, which the three-value version could not express — a school year has two
 * terms and neither quarterly nor yearly is that.
 */
export type RecurrencePeriod = 'half-yearly' | 'monthly' | 'quarterly' | 'yearly'

/**
 * What the scheduler leaves behind on the day.
 *
 * The design's default is `issued`, and says why the tempting one is wrong: *"Koncept,
 * který nikdo nehlídá, by opakování zbavil smyslu — ten je právě v tom, že se o to nikdo
 * nestará."* `draft` is for the customer whose invoice somebody genuinely wants to read
 * before it goes.
 */
export type RecurrenceOutcome = 'draft' | 'issued'

/**
 * How the plan stops. All three of the design's endings, "a všechny jsou vidět".
 *
 * A tagged union rather than three nullable fields, because exactly one of them is true
 * at a time and the nullable version would let a plan claim to end both after twelve
 * invoices and in March.
 */
export type RecurrenceEnd =
  | { kind: 'after-count'; count: number }
  | { kind: 'on-date'; on: Temporal.PlainDate }
  | { kind: 'when-switched-off' }

/**
 * One line of every invoice the plan writes.
 *
 * No `total`: a plan is not a document, and the line total is arithmetic done at issue —
 * see `recurringItems`. `description` may carry `{mesic}`, which is filled in from the
 * issue date rather than from the day the plan was written.
 */
export type RecurrenceItem = {
  description: string
  /** 1-based, in the order the form left them. */
  position: number
  quantity: number
  unit: string
  unitPrice: Hellers
}

/** Who switched the plan off, and when. Kept for as long as the plan is. */
export type RecurrencePause = {
  at: Temporal.Instant
  by: Author
}

/**
 * Who stopped the plan for good, and when.
 *
 * Distinct from a pause, and the design draws them as two different things in the same
 * panel: *"pozastaveno (plán zůstane, jde zapnout)"* against *"ukončeno (definitivně, jen
 * záznam)"*. Ending was previously only ever derived — a spent count, a date gone by —
 * which left the plan that runs until somebody stops it with no way to be stopped at all
 * except a pause that reads as temporary.
 *
 * Still not a deletion. The invoices it wrote have to keep pointing somewhere.
 */
export type RecurrenceEnded = {
  at: Temporal.Instant
  by: Author
}

/** Who set the plan up or changed it, and when. Always a person, since the scheduler does neither. */
export type RecurrenceAudit = {
  at: Temporal.Instant
  by: PersonAuthor
}

export type RecurrenceId = string

export type RecurrencePlan = {
  /** Null on a plan older than this record, as `updated` is. */
  created: RecurrenceAudit | null
  customerId: CustomerId
  end: RecurrenceEnd
  /** Null until somebody stops it for good. */
  ended: RecurrenceEnded | null
  id: RecurrenceId
  /** How many invoices this plan has actually produced. Feeds "zbývá 9 z 12". */
  issued: number
  items: RecurrenceItem[]
  /** The scheduled date the last invoice was written for. Null before the first one. */
  lastIssuedOn: Temporal.PlainDate | null
  /**
   * What the panel of rules calls this one — "Nájem sálu — Příkladná 11".
   *
   * A customer can hold several standing orders at once and the design lists them side by
   * side, so they need telling apart by something better than their first line: two rules
   * can bill the same item at different rhythms, and "měsíčně od 1. 8. · 8 400 Kč" is a
   * description of a schedule, not a name for it.
   */
  name: string
  /**
   * The purchase order every invoice this rule writes is billed under.
   *
   * The rule is bounded exactly like an order — one piece of work, one rhythm, one period,
   * one price — so a standing arrangement and the order that authorises it describe the
   * same agreement. Holding it here is what makes replacing the order one edit in one
   * place instead of a number retyped onto every invoice the rule has left to write; it is
   * the same argument the prices rest on, and `recurringItems` states it: the plan is the
   * source, never the last document.
   *
   * Invoices already issued keep the number they went out with. Changing it here is not a
   * correction of the past, and an issued document is corrected the ordinary way.
   */
  orderNumber: string
  outcome: RecurrenceOutcome
  /**
   * The first day the plan owes an invoice for: when it was set up, switched on again or given
   * another schedule. Null on a plan older than this record, which owes from `startsOn`.
   */
  owesFrom: Temporal.PlainDate | null
  /** Null while the plan is running. */
  paused: RecurrencePause | null
  period: RecurrencePeriod
  /**
   * The first day the plan may fire on, the day of the month it fires on, and the month
   * the rhythm is counted from — all three at once.
   *
   * The design settles a standing order the way a bank does: a frequency, a start of
   * validity and an end. There is deliberately no separate "day of the month", because
   * the start date already carries it and two fields that must agree are two fields that
   * can disagree — a plan starting 15. 8. and claiming to fire on the 3rd is a state the
   * type should not be able to hold.
   *
   * The anchor half matters just as much: a quarterly plan is undefined without one —
   * "every three months" has to start somewhere, and the difference
   * between January/April/July and February/May/August is not something to leave to
   * whatever month the record happened to be saved in.
   */
  startsOn: Temporal.PlainDate
  /** The last change of what the plan says or of its running. A pause and an end keep their own. */
  updated: RecurrenceAudit | null
  /**
   * When a due invoice first waited for the check whether the person who signs for the association
   * is in an access group; `null` while nothing waits (`scheduled-act.ts`).
   */
  waitingSince: Temporal.Instant | null
}

/**
 * What the rule editor supplies.
 *
 * The identity, the counters and the pause are the store's, not the form's: saving a
 * changed price must not reset "zbývá 9 z 12", it certainly must not restart a paused
 * plan, and which rule is being edited is carried by the URL rather than by the body.
 */
export type RecurrencePlanDraft = Omit<
  RecurrencePlan,
  | 'created'
  | 'customerId'
  | 'ended'
  | 'id'
  | 'issued'
  | 'lastIssuedOn'
  | 'owesFrom'
  | 'paused'
  | 'updated'
  | 'waitingSince'
>

/**
 * Whose name goes in the history of an invoice nobody asked for.
 *
 * The design's reason for the tag showing a literal date — *"plánovač běží uvnitř
 * aplikace"* — is also the reason this is not the display name of whoever happens to be
 * signed in: nobody pressed anything, and the history must not suggest somebody did.
 */
export const SCHEDULER = namedAuthor('Plánovač')

const STEP_MONTHS: Record<RecurrencePeriod, number> = {
  'half-yearly': 6,
  monthly: 1,
  quarterly: 3,
  yearly: 12,
}

/** Which days a plan falls on, whatever it bills. */
type Rhythm = Pick<RecurrencePlan, 'period' | 'startsOn'>

/** The month the rhythm is counted from, as a first-of-month date. */
function anchorMonth(plan: Rhythm): Temporal.PlainDate {
  return plan.startsOn.with({ day: 1 })
}

/**
 * The `index`-th scheduled date, counting from the anchor month.
 *
 * A plan starting on the 31st still fires in February, on the 28th. The start date is a
 * promise about happening once a period, not about the number printed on the calendar,
 * and a plan that silently skipped the short months would be the kind of bug nobody
 * notices until the accounts are being closed.
 */
function occurrence(plan: Rhythm, index: number): Temporal.PlainDate {
  let month = anchorMonth(plan).add({ months: index * STEP_MONTHS[plan.period] })
  return month.with({ day: Math.min(plan.startsOn.day, month.daysInMonth) })
}

/** How many steps from the anchor to the month `date` falls in, never below zero. */
function indexOfMonth(plan: Rhythm, date: Temporal.PlainDate): number {
  let months = anchorMonth(plan).until(date.with({ day: 1 }), { largestUnit: 'month' }).months
  return Math.max(0, Math.floor(months / STEP_MONTHS[plan.period]))
}

function isBefore(left: Temporal.PlainDate, right: Temporal.PlainDate): boolean {
  return Temporal.PlainDate.compare(left, right) < 0
}

function laterOf(left: Temporal.PlainDate, right: Temporal.PlainDate): Temporal.PlainDate {
  return isBefore(left, right) ? right : left
}

/**
 * How many invoices the plan still owes, or null when it is not counting.
 *
 * Only the "Po 12 fakturách" ending has an answer — the design prints it as
 * "zbývá 9 z 12". The other two endings are not a countdown, and returning 0 for them
 * would read as "finished".
 */
export function remainingIssues(plan: RecurrencePlan): number | null {
  return plan.end.kind === 'after-count' ? Math.max(0, plan.end.count - plan.issued) : null
}

/**
 * The scheduled dates still to come, soonest first, at most `limit` of them.
 *
 * `from` is "today", for the design's preview
 * *"Nejbližší vystavení: 1. 8. 2026 · 1. 9. 2026 · 1. 10. 2026"*. Dates the plan has
 * already been run for are excluded regardless of `from`, so the preview cannot offer a
 * day whose invoice is already in the customer's inbox. A day gone by that the plan still owes, since
 * no run has got to it or the signer's check has no answer yet, comes first: its invoice is the next.
 *
 * Pausing does not shorten this list. A paused plan is one that will resume, and the
 * design keeps its dates on screen — what a pause stops is `dueIssueDate`.
 */
export function upcomingIssueDates(
  plan: RecurrencePlan,
  from: Temporal.PlainDate,
  limit: number,
): Temporal.PlainDate[] {
  let dates: Temporal.PlainDate[] = []
  if (limit <= 0 || plan.ended !== null) return dates

  let remaining = remainingIssues(plan)
  if (remaining !== null && remaining <= 0) return dates

  let owed = dueIssueDate(plan, from)
  if (owed !== null && isBefore(owed, from)) dates.push(owed)
  if (dates.length === remaining) return dates

  let earliest = laterOf(
    laterOf(from, plan.startsOn),
    plan.lastIssuedOn === null ? plan.startsOn : plan.lastIssuedOn.add({ days: 1 }),
  )
  let index = indexOfMonth(plan, earliest)

  // Two candidates more than asked for: the occurrence in `earliest`'s own month can
  // fall earlier in that month than `earliest` does, and that is the only way a
  // candidate is skipped — the dates climb by at least four weeks a step.
  for (let step = 0; step < limit + 2 && dates.length < limit; step += 1) {
    let date = occurrence(plan, index + step)
    if (isBefore(date, earliest)) continue
    if (plan.end.kind === 'on-date' && isBefore(plan.end.on, date)) break

    dates.push(date)
    if (remaining !== null && dates.length === remaining) break
  }

  return dates
}

/** The soonest day the plan will write an invoice for, or null when it is finished. */
export function nextIssueOn(
  plan: RecurrencePlan,
  from: Temporal.PlainDate,
): Temporal.PlainDate | null {
  return upcomingIssueDates(plan, from, 1)[0] ?? null
}

/**
 * The last day the plan will ever fire on, or null when only switching it off stops it.
 *
 * The design shows it beside the countdown — "zbývá 9 z 12 · poslední 1. 4. 2027" — so
 * for a counting plan it is read off the remaining dates, and it therefore assumes the
 * plan is not paused again between now and then. That assumption is the honest one:
 * a pause has no end date to predict from.
 */
export function finalIssueOn(
  plan: RecurrencePlan,
  from: Temporal.PlainDate,
): Temporal.PlainDate | null {
  if (plan.end.kind === 'when-switched-off') return null

  if (plan.end.kind === 'after-count') {
    let remaining = Math.min(remainingIssues(plan) ?? 0, FURTHEST_ISSUES)
    return upcomingIssueDates(plan, from, remaining).at(-1) ?? null
  }

  // Walking back rather than forward: the month of the end date holds the last candidate
  // unless its day has already passed, which costs one step to find out and stays cheap
  // for a monthly plan that runs for a decade.
  let end = plan.end.on
  for (let index = indexOfMonth(plan, end); index >= 0; index -= 1) {
    let date = occurrence(plan, index)
    if (isBefore(end, date)) continue
    return isBefore(date, plan.startsOn) ? null : date
  }

  return null
}

/** How many dates are still to come before the plan ends, or null when only somebody ends it. */
export function remainingDates(plan: RecurrencePlan, from: Temporal.PlainDate): number | null {
  if (plan.end.kind === 'when-switched-off') return null
  return upcomingIssueDates(plan, from, FURTHEST_ISSUES).length
}

/** What one invoice of the plan comes to for a customer whose invoices round off so. */
export function planTotal(plan: Pick<RecurrencePlan, 'items'>, rounding: Rounding): Hellers {
  let sum = plan.items.reduce((total, item) => total + lineTotal(item.quantity, item.unitPrice), 0)
  return roundTotal(sum, rounding)
}

/** Whether any description carries a mark, which every invoice fills in from its own date. */
export function hasMarks(items: readonly Pick<RecurrenceItem, 'description'>[]): boolean {
  return items.some((item) => hasMark(item.description))
}

type Schedule = Pick<RecurrencePlan, 'end' | 'period' | 'startsOn'>

/** Whether both fire on the same days and end the same way. */
export function isSameSchedule(left: Schedule, right: Schedule): boolean {
  return (
    left.period === right.period &&
    left.startsOn.equals(right.startsOn) &&
    endText(left.end) === endText(right.end)
  )
}

/**
 * From which day a plan owes its invoices once it has another schedule, and since when it waits for
 * the signer's check. Another schedule counts from `on`, so moving the start or the end back issues
 * nothing for the days gone by. An invoice already due stays owed only while its day is the one the
 * new schedule owes too.
 */
export function rescheduled(
  plan: RecurrencePlan,
  schedule: Schedule,
  on: Temporal.PlainDate,
): Pick<RecurrencePlan, 'owesFrom' | 'waitingSince'> {
  if (isSameSchedule(plan, schedule)) {
    return { owesFrom: plan.owesFrom, waitingSince: plan.waitingSince }
  }

  let owed = dueIssueDate(plan, on)
  let { end, period, startsOn } = schedule
  let stillOwed =
    owed === null ? null : dueIssueDate({ ...plan, end, owesFrom: owed, period, startsOn }, on)
  return owed !== null && stillOwed !== null && owed.equals(stillOwed)
    ? { owesFrom: owed, waitingSince: plan.waitingSince }
    : { owesFrom: on, waitingSince: null }
}

function endText(end: RecurrenceEnd): string {
  if (end.kind === 'after-count') return `${end.kind} ${end.count}`
  return end.kind === 'on-date' ? `${end.kind} ${end.on.toString()}` : end.kind
}

/**
 * The scheduled date the plan owes an invoice for on `on`, or null when it owes none.
 *
 * The date it is due under, not `on` itself: a scheduler that did not run on the 1st
 * still writes that invoice on the 2nd, dated the 1st, because the plan promised the 1st.
 * Running the tick twice in one day writes nothing the second time — `lastIssuedOn` has
 * moved onto the date by then.
 *
 * ## The most recent missed date, never the backlog
 *
 * A server that was off for three months owes **one** invoice, for the last of them. Working
 * forward from the oldest outstanding date would post three, back-dated, and "proč přestaly chodit
 * faktury" is a much better question to have to answer than "proč jich najednou přišlo pět".
 *
 * ## Nothing from before somebody decided
 *
 * A plan set up, switched on or moved to other days today owes nothing for the days before today
 * (`owesFrom`): every screen promises the next date to come, and an invoice dated three weeks back
 * would spend a number on a month nobody asked it for. A paused plan owes nothing at all.
 */
export function dueIssueDate(
  plan: RecurrencePlan,
  on: Temporal.PlainDate,
): Temporal.PlainDate | null {
  if (plan.ended !== null || plan.paused !== null) return null

  let remaining = remainingIssues(plan)
  if (remaining !== null && remaining <= 0) return null

  // Walking back from `on`'s own cycle: the first candidate at or before `on` is the one
  // that is due, and it takes at most a step to find because the dates are a month or
  // more apart.
  for (let index = indexOfMonth(plan, on); index >= 0; index -= 1) {
    let date = occurrence(plan, index)
    if (isBefore(on, date)) continue
    if (isBefore(date, plan.startsOn)) return null
    if (plan.owesFrom !== null && isBefore(date, plan.owesFrom)) return null
    if (plan.lastIssuedOn !== null && !isBefore(plan.lastIssuedOn, date)) return null
    if (plan.end.kind === 'on-date' && isBefore(plan.end.on, date)) return null

    return date
  }

  return null
}

/**
 * How many rules still have an invoice to issue, now or on a day to come, for the sentences of
 * Nastavení about who signs for the association. One that is paused, ended or has issued its last
 * issues nothing, and one that leaves drafts names nobody.
 */
export function countIssuingPlans(
  plans: readonly RecurrencePlan[],
  on: Temporal.PlainDate,
): number {
  return plans.filter(
    (plan) => plan.outcome === 'issued' && plan.paused === null && nextIssueOn(plan, on) !== null,
  ).length
}

/**
 * "srpen" — what `{mesic}` becomes, in the nominative and without the year.
 *
 * The year used to come with it, on the reasoning that "leden" alone is ambiguous over a
 * two-year plan. The design settles it the other way and is right to: it gives the year
 * its own mark, so *"Vedení kroužku — {mesic} {rok}"* says the same thing while
 * *"Předplatné na rok {rok}"* becomes possible at all. A mark called "měsíc" that
 * silently printed a year was the surprising half of that bargain.
 */
export function monthLabel(on: Temporal.PlainDate): string {
  return on.toLocaleString('cs-CZ', { month: 'long' })
}

/** "3. čtvrtletí" — the calendar quarter `on` falls in. */
export function quarterLabel(on: Temporal.PlainDate): string {
  return `${Math.ceil(on.month / 3)}. čtvrtletí`
}

/**
 * "1.–31. 8. 2026" — the whole stretch this invoice covers.
 *
 * Runs from the issue date to the day before the next one falls due, which is what makes
 * it useful on a line: a quarterly plan issued on 1. 8. is billing August to October, and
 * writing that out is the difference between an invoice the customer can file and one
 * they have to ask about.
 *
 * The parts the two ends share are printed once — "1.–31. 8. 2026" rather than
 * "1. 8. 2026 – 31. 8. 2026" — because the repetition is what makes the long form hard
 * to read at the end of a description.
 */
export function periodLabel(on: Temporal.PlainDate, rhythm: Rhythm): string {
  let until = occurrence(rhythm, indexOfMonth(rhythm, on) + 1).subtract({ days: 1 })

  if (on.year !== until.year) {
    return `${on.day}. ${on.month}. ${on.year} – ${until.day}. ${until.month}. ${until.year}`
  }
  if (on.month !== until.month) {
    return `${on.day}. ${on.month}. – ${until.day}. ${until.month}. ${until.year}`
  }

  return `${on.day}.–${until.day}. ${until.month}. ${until.year}`
}

/** What each mark becomes on an invoice issued on the day `on`. */
export function markValues(on: Temporal.PlainDate, rhythm: Rhythm): MarkValues {
  return {
    ctvrtleti: quarterLabel(on),
    mesic: monthLabel(on),
    obdobi: periodLabel(on, rhythm),
    rok: String(on.year),
  }
}

/**
 * Fills the marks in from the issue date and the plan's rhythm.
 *
 * The design's vocabulary is closed and four marks long — *"konečný slovník čtyř
 * tlačítek"* — which is the point: an open set would need documenting, and a description
 * is not a template language. `{obdobi}` is the one that needs the period as well as the
 * date, because "the interval this invoice covers" is a month or a quarter depending on
 * the plan, not on the day it happens to be issued.
 *
 * Through `fillTemplate`, so an unknown mark is left as it was typed here too.
 */
export function expandRecurringDescription(
  description: string,
  on: Temporal.PlainDate,
  rhythm: Rhythm,
): string {
  return fillTemplate(description, markValues(on, rhythm))
}

/**
 * The plan's lines as they go onto the invoice issued on `on`.
 *
 * The prices come from here and nowhere else — *"Cena se bere odsud, ne z poslední
 * faktury"* — which is what stops a plan from quietly re-billing last year's rate after
 * somebody edits it.
 */
export function recurringItems(plan: RecurrencePlan, on: Temporal.PlainDate): InvoiceItem[] {
  return plan.items.map((item, index) => ({
    description: expandRecurringDescription(item.description, on, plan),
    position: index + 1,
    quantity: item.quantity,
    total: lineTotal(item.quantity, item.unitPrice),
    unit: item.unit,
    unitPrice: item.unitPrice,
  }))
}
