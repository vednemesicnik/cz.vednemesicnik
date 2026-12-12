import { MESSAGES, plainDate } from './meeting-form.ts'

/**
 * The nearest proposed date from `today` on, before which an extended voting has to end (`14i`),
 * or `null` when no date is left to vote on.
 */
export function extensionLimit(
  slots: readonly { startsAt: Temporal.PlainDateTime }[],
  today: Temporal.PlainDate,
): Temporal.PlainDate | null {
  let later = slots
    .map((slot) => slot.startsAt.toPlainDate())
    .filter((day) => Temporal.PlainDate.compare(day, today) >= 0)
    .sort(Temporal.PlainDate.compare)
  return later[0] ?? null
}

/**
 * The last day voting may be extended to (`14i`): the day before the nearest date still to come,
 * or `null` when that is before `today` and ⋯ offers no extension (`14b`).
 */
export function lastExtensionDay(
  slots: readonly { startsAt: Temporal.PlainDateTime }[],
  today: Temporal.PlainDate,
): Temporal.PlainDate | null {
  let limit = extensionLimit(slots, today)
  if (limit === null) return null
  let last = limit.subtract({ days: 1 })
  return Temporal.PlainDate.compare(last, today) < 0 ? null : last
}

/**
 * Whether voting still runs tomorrow: as it is, only once its end is moved, or no more. What an
 * e-mail the day's cap stopped can wait for.
 */
export type VotingTomorrow = 'extendable' | 'over' | 'runs'

export function votingTomorrow(
  meeting: {
    deadline: Temporal.PlainDate
    slots: readonly { startsAt: Temporal.PlainDateTime }[]
  },
  today: Temporal.PlainDate,
): VotingTomorrow {
  if (Temporal.PlainDate.compare(meeting.deadline, today) > 0) return 'runs'
  let last = lastExtensionDay(meeting.slots, today)
  return last !== null && Temporal.PlainDate.compare(last, today) > 0 ? 'extendable' : 'over'
}

export type ExtensionCheck =
  | { deadline: Temporal.PlainDate; ok: true }
  | { error: string; ok: false }

/**
 * Checks the new last day of voting (`14i`): today or later, and before the nearest proposed date
 * still to come.
 */
export function checkExtension(
  value: string,
  slots: readonly { startsAt: Temporal.PlainDateTime }[],
  today: Temporal.PlainDate,
): ExtensionCheck {
  let deadline = plainDate(value.trim())
  if (deadline === null) return { error: MESSAGES.deadlineMissing, ok: false }
  if (Temporal.PlainDate.compare(deadline, today) < 0) {
    return { error: MESSAGES.deadlinePast, ok: false }
  }
  let limit = extensionLimit(slots, today)
  if (limit === null || Temporal.PlainDate.compare(deadline, limit) >= 0) {
    return { error: MESSAGES.extensionAfterNearest(limit ?? today), ok: false }
  }
  return { deadline, ok: true }
}
