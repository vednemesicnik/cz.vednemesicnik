/**
 * What somebody asked whether they go on with Vedneměsíčník gets and when (#1591), counted from the
 * day the question was confirmed as sent. The step in force is worked out anew from what was
 * confirmed, so after an outage only the last of the missed e-mails goes.
 */

/** The e-mails of one round; `drop` is the notice of the drop, the others come before it. */
export type ActivityStep =
  | 'question'
  | 'first-reminder'
  | 'second-reminder'
  | 'final-warning'
  | 'drop'

/** An e-mail of a round to one address. */
export type ActivityNotice = {
  email: string
  /** The day the mail service confirmed it; `null` until then. */
  sentOn: Temporal.PlainDate | null
  step: ActivityStep
}

const DROPS_AFTER = 84

/** How long before the drop the final warning must have been confirmed. */
const WARNED_FOR = 7

const LADDER: readonly { after: number; step: ActivityStep }[] = [
  { after: 0, step: 'question' },
  { after: 28, step: 'first-reminder' },
  { after: 56, step: 'second-reminder' },
  { after: 77, step: 'final-warning' },
  { after: DROPS_AFTER, step: 'drop' },
]

/** What the ladder is worked out from. */
export type LadderRound = {
  /** `null` while the question is not confirmed. */
  askedOn: Temporal.PlainDate | null
  /** The addresses the person has now. */
  emails: readonly string[]
  notices: readonly ActivityNotice[]
}

function later(one: Temporal.PlainDate, other: Temporal.PlainDate): Temporal.PlainDate {
  return Temporal.PlainDate.compare(one, other) > 0 ? one : other
}

function isReached(date: Temporal.PlainDate, today: Temporal.PlainDate): boolean {
  return Temporal.PlainDate.compare(date, today) <= 0
}

/**
 * The last day the step was confirmed at an address the person still has. The last, so that no
 * final warning names a day later than the drop: an address given back after another took its place
 * would bring the older warning into force again.
 */
export function confirmedOn(
  step: ActivityStep,
  { emails, notices }: Pick<LadderRound, 'emails' | 'notices'>,
): Temporal.PlainDate | null {
  let days = notices
    .filter((notice) => notice.step === step && emails.includes(notice.email))
    .flatMap(({ sentOn }) => sentOn ?? [])
    .toSorted(Temporal.PlainDate.compare)
  return days.at(-1) ?? null
}

/** The step in force. Without a final warning confirmed in time, the warning is it, not the drop. */
export function stepInForce(round: LadderRound, today: Temporal.PlainDate): ActivityStep {
  let { askedOn } = round
  if (askedOn === null) return 'question'
  let { step } = LADDER.findLast(({ after }) => isReached(askedOn.add({ days: after }), today))!
  if (step !== 'drop') return step
  let warnedOn = confirmedOn('final-warning', round)
  let isWarned = warnedOn !== null && isReached(warnedOn.add({ days: WARNED_FOR }), today)
  return isWarned ? 'drop' : 'final-warning'
}

/**
 * The addresses the step's e-mail is still to go to: all of them until one confirms it, then those
 * where it was tried in vain. So an address added later does not start the step again, and one that
 * replaced the only confirmed address does.
 */
export function addressesToMail(
  step: ActivityStep,
  { emails, notices }: Pick<LadderRound, 'emails' | 'notices'>,
): string[] {
  if (confirmedOn(step, { emails, notices }) === null) return [...emails]
  return emails.filter((email) =>
    notices.some(
      (notice) => notice.step === step && notice.email === email && notice.sentOn === null,
    ),
  )
}

/**
 * The last e-mail before the drop that somebody confirmed as sent and its day: at an address the
 * person still has, else the question, wherever it went. `null` while nothing is confirmed.
 */
export function lastConfirmed(
  round: LadderRound,
): { on: Temporal.PlainDate; step: Exclude<ActivityStep, 'drop'> } | null {
  for (let step of ['final-warning', 'second-reminder', 'first-reminder', 'question'] as const) {
    let on = confirmedOn(step, round)
    if (on !== null) return { on, step }
  }
  return round.askedOn === null ? null : { on: round.askedOn, step: 'question' }
}

/** The day the final warning sent `today` says the person will be outside the newsroom from. */
export function dropsFrom(
  round: LadderRound & { askedOn: Temporal.PlainDate },
  today: Temporal.PlainDate,
): Temporal.PlainDate {
  let warnedOn = confirmedOn('final-warning', round) ?? today
  return later(round.askedOn.add({ days: DROPS_AFTER }), warnedOn.add({ days: WARNED_FOR }))
}

/**
 * Whether a round still open when the next one begins starts again as that one: its question never
 * left, or its ladder was over by then and only an outage or a missing address kept it open.
 */
export function startsAgain(
  askedOn: Temporal.PlainDate | null,
  beginsOn: Temporal.PlainDate,
): boolean {
  return askedOn === null || isReached(askedOn.add({ days: DROPS_AFTER }), beginsOn)
}
