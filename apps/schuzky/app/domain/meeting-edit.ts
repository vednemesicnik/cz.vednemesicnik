import {
  checkSlotRows,
  checkTexts,
  durationOf,
  DURATIONS,
  type MeetingFormErrors,
  type MeetingFormValues,
  MESSAGES,
  plainDate,
  readMeetingForm,
  rowStart,
} from './meeting-form.ts'
import { pragueDate, pragueInstant } from './time.ts'
import { extensionLimit } from './voting-extension.ts'

/*
 * Editing a meeting while it votes (`14f`, `14g`; `product.md` § Votes, _Editing after the first
 * vote_). The form stands open while others vote, so it says how it was drawn: with or without
 * votes, and with which dates. How it was drawn decides how it is read; what is in the store when
 * it is saved decides what is locked. Pure: the store hands in the rows its transaction read.
 */

/** The fields the edit form has beside those of a new meeting. */
export const EDIT_FIELDS = {
  /** An id of a proposed date the form was drawn with, once each. */
  drawnSlot: 'drawn_slot',
  /** Sent by a form drawn while the others' votes were visible. */
  drawnVisible: 'drawn_visible',
  /** Sent by a form drawn after the first vote. */
  drawnVoted: 'drawn_voted',
  /** An id of a proposed date marked _Odebrat_. */
  removeSlot: 'remove_slot',
} as const

/** The meeting as a form is drawn from it and checked against it. */
export type EditableMeeting = {
  areVotesVisible: boolean
  deadline: Temporal.PlainDate
  description: string
  durationMinutes: number
  /** Whether anybody has voted, the organiser included. */
  hasVotes: boolean
  place: string
  slots: readonly { id: number; startsAt: Temporal.PlainDateTime }[]
  title: string
}

/** What was sent, as it was typed, and how the form that sent it was drawn. */
export type EditFormValues = Pick<
  MeetingFormValues,
  | 'areVotesVisible'
  | 'deadline'
  | 'description'
  | 'duration'
  | 'durationOther'
  | 'place'
  | 'slots'
  | 'title'
> & {
  drawn: { areVotesVisible: boolean; hasVotes: boolean; slotIds: number[] }
  /** The proposed dates marked _Odebrat_, which only a form drawn after the first vote has. */
  removedSlots: number[]
}

export type EditFormErrors = Omit<MeetingFormErrors, 'invitees'>

/** What a save writes. Dates are added and removed, never changed: a vote holds for a time. */
export type EditPlan = {
  added: Temporal.PlainDateTime[]
  areVotesVisible: boolean
  deadline: Temporal.PlainDate
  description: string
  durationMinutes: number
  place: string
  /** The ids of the dates that go, with their votes. */
  removed: number[]
  title: string
}

/**
 * What changed under an open form that this save depends on (`14n`): somebody voted first, nobody
 * has a vote any more, or the votes were hidden and cannot be shown again.
 */
export type LockChange = 'first-vote' | 'no-vote' | 'votes-hidden'

export type EditCheck =
  | { plan: EditPlan; status: 'planned' }
  | { errors: EditFormErrors; status: 'refused' }
  /** `errors` are those of the fields that come back as they were typed. */
  | { change: LockChange; errors: EditFormErrors; status: 'locks-changed' }

/** A meeting as its page reads it, as the form is drawn from it. */
export function editableOf(
  meeting: Omit<EditableMeeting, 'hasVotes'> & { invitees: readonly { votedAt: unknown }[] },
): EditableMeeting {
  return { ...meeting, hasVotes: meeting.invitees.some((invitee) => invitee.votedAt !== null) }
}

/** A stored date as a row of the form holds it. */
function rowOf(start: Temporal.PlainDateTime): { day: string; time: string } {
  return {
    day: start.toPlainDate().toString(),
    time: start.toPlainTime().toString({ smallestUnit: 'minute' }),
  }
}

/** How a form drawn from `current` says it was drawn. */
function drawnFrom(current: EditableMeeting): EditFormValues['drawn'] {
  return {
    areVotesVisible: current.areVotesVisible,
    hasVotes: current.hasVotes,
    slotIds: current.slots.map((slot) => slot.id),
  }
}

function lengthOf(current: EditableMeeting): Pick<EditFormValues, 'duration' | 'durationOther'> {
  let { durationMinutes } = current
  return DURATIONS.some((minutes) => minutes === durationMinutes)
    ? { duration: String(durationMinutes), durationOther: '' }
    : { duration: 'other', durationOther: String(durationMinutes) }
}

/** The form as `/m/{key}/edit` first draws it: the meeting as it is stored. */
export function storedForm(current: EditableMeeting): EditFormValues {
  return {
    areVotesVisible: current.areVotesVisible,
    deadline: current.deadline.toString(),
    description: current.description,
    drawn: drawnFrom(current),
    ...lengthOf(current),
    place: current.place,
    removedSlots: [],
    /* After the first vote the proposed dates are lines of text and the rows only new ones. */
    slots: current.hasVotes ? [] : current.slots.map((slot) => rowOf(slot.startsAt)),
    title: current.title,
  }
}

/**
 * A form that was not saved, drawn again over the meeting as it is now. What was typed stays. The
 * marks of _Odebrat_ and the changes of the proposed dates and the length stay only while
 * `areDatesKept` and the form was drawn with the same locks: they were decided without the votes
 * the organiser sees now. The errors of the date rows move with their rows.
 */
export function redrawnForm(
  current: EditableMeeting,
  form: EditFormValues,
  errors: EditFormErrors,
  areDatesKept: boolean,
): { errors: EditFormErrors; values: EditFormValues } {
  let isSame = areDatesKept && form.drawn.hasVotes === current.hasVotes
  let wasDrawn = new Set(form.drawn.slotIds)
  let isStored = (start: Temporal.PlainDateTime | null, isDrawnToo: boolean) =>
    start !== null &&
    current.slots.some(
      (slot) => slot.startsAt.equals(start) && (isDrawnToo || !wasDrawn.has(slot.id)),
    )

  /* The rows typed, without those that stand in the meeting already: the rest of it is drawn
     from the store, as lines after the first vote and as rows before it. */
  let typed = form.slots
    .map((row, index) => ({ error: errors.slotRows?.[index], row }))
    .filter(({ row }) => !isStored(rowStart(row), !isSame))
  let stored = current.slots
    .filter((slot) => !current.hasVotes && (!isSame || !wasDrawn.has(slot.id)))
    .map((slot) => ({ error: undefined, row: rowOf(slot.startsAt) }))
  let rows = [...stored, ...typed]

  let slotRows = Object.fromEntries(
    rows.flatMap(({ error }, index) => (error === undefined ? [] : [[index, error] as const])),
  )
  let { slotRows: _, ...fieldErrors } = errors
  return {
    errors: Object.keys(slotRows).length === 0 ? fieldErrors : { ...fieldErrors, slotRows },
    values: {
      ...form,
      areVotesVisible: form.areVotesVisible && !areVotesLockedHidden(current),
      drawn: drawnFrom(current),
      ...(isSame && !current.hasVotes ? {} : lengthOf(current)),
      removedSlots: isSame
        ? form.removedSlots.filter((id) => current.slots.some((slot) => slot.id === id))
        : [],
      slots: rows.map(({ row }) => row),
    },
  }
}

/** Whether a form drawn with the dates as fields gave one of them another start. */
export function hasRewrittenDate(current: EditableMeeting, form: EditFormValues): boolean {
  if (form.drawn.hasVotes) return false
  let starts = form.slots.map(rowStart).filter((start) => start !== null)
  let isStored = (start: Temporal.PlainDateTime) =>
    current.slots.some((slot) => slot.startsAt.equals(start))
  return (
    starts.some((start) => !isStored(start)) &&
    current.slots.some(
      (slot) =>
        form.drawn.slotIds.includes(slot.id) &&
        !starts.some((start) => start.equals(slot.startsAt)),
    )
  )
}

/** What was typed and not stored, for a form that can be saved no more (`14n`). */
export type UnsavedTexts = {
  description?: string
  place?: string
  /** The dates the meeting does not have, in time order. */
  starts: Temporal.PlainDateTime[]
  title?: string
}

/** The texts and dates of `form` that differ from `current`, an emptied text left out. */
export function unsavedTexts(current: EditableMeeting, form: EditFormValues): UnsavedTexts {
  let { description, place, title } = checkTexts(form)
  let keep = (typed: string, stored: string) =>
    typed === '' || typed === stored ? undefined : typed
  let starts = form.slots
    .map(rowStart)
    .filter((start) => start !== null)
    .filter((start) => !current.slots.some((slot) => slot.startsAt.equals(start)))
  return {
    description: keep(description, current.description),
    place: keep(place, current.place),
    starts: starts.sort(Temporal.PlainDateTime.compare),
    title: keep(title, current.title),
  }
}

function slotIds(data: FormData, name: string): number[] {
  return [
    ...new Set(
      data
        .getAll(name)
        .filter((value): value is string => typeof value === 'string' && /^\d{1,15}$/.test(value))
        .map(Number),
    ),
  ]
}

/** Reads what the edit form sent, nothing checked yet. */
export function readEditForm(data: FormData): EditFormValues {
  let { areVotesVisible, deadline, description, duration, durationOther, place, slots, title } =
    readMeetingForm(data)
  return {
    areVotesVisible,
    deadline,
    description,
    drawn: {
      areVotesVisible: data.has(EDIT_FIELDS.drawnVisible),
      hasVotes: data.has(EDIT_FIELDS.drawnVoted),
      slotIds: slotIds(data, EDIT_FIELDS.drawnSlot),
    },
    duration,
    durationOther,
    place,
    removedSlots: slotIds(data, EDIT_FIELDS.removeSlot),
    slots,
    title,
  }
}

/** Whether the others' votes are locked hidden: hidden, with a vote sent while they were. */
export function areVotesLockedHidden(
  meeting: Pick<EditableMeeting, 'areVotesVisible' | 'hasVotes'>,
): boolean {
  return meeting.hasVotes && !meeting.areVotesVisible
}

/**
 * The dates the form leaves the meeting with. A start that stays keeps its row and its votes; a
 * changed one is a date removed and a date added. A date stored since the form was drawn stays,
 * and counts as already added, so a form sent twice is not refused for what its first send saved.
 */
function checkDates(
  current: EditableMeeting,
  form: EditFormValues,
  durationMinutes: number,
  at: Temporal.Instant,
): {
  added: Temporal.PlainDateTime[]
  errors: Pick<EditFormErrors, 'slotRows' | 'slots'>
  remaining: Temporal.PlainDateTime[]
  removed: number[]
} {
  let { drawn } = form
  let wasDrawn = new Set(drawn.slotIds)
  let isRemoved = new Set(form.removedSlots)
  let storedAt = (start: Temporal.PlainDateTime) =>
    current.slots.find((slot) => slot.startsAt.equals(start))

  let { errors: slotRows, starts } = checkSlotRows(form.slots, at, (start) => {
    let stored = storedAt(start)
    if (stored === undefined) return false
    if (!drawn.hasVotes || !wasDrawn.has(stored.id)) return true
    return {
      field: 'day',
      message: isRemoved.has(stored.id) ? MESSAGES.slotBeingRemoved : MESSAGES.duplicateSlot,
    }
  })

  /* Before the first vote the rows are the whole list; after it they are only the new dates. */
  let staying = current.slots.filter((slot) =>
    drawn.hasVotes
      ? !isRemoved.has(slot.id)
      : !wasDrawn.has(slot.id) || starts.some((start) => start.equals(slot.startsAt)),
  )
  let isLengthNew = durationMinutes !== current.durationMinutes
  let kept = isLengthNew ? [] : staying
  let remaining = [
    ...staying.map((slot) => slot.startsAt),
    ...starts.filter((start) => storedAt(start) === undefined),
  ].sort(Temporal.PlainDateTime.compare)

  let errors: Pick<EditFormErrors, 'slotRows' | 'slots'> = {}
  if (Object.keys(slotRows).length > 0) {
    errors.slotRows = slotRows
  } else if (!remaining.some((start) => Temporal.Instant.compare(pragueInstant(start), at) > 0)) {
    errors.slots = remaining.length === 0 ? MESSAGES.noSlot : MESSAGES.noSlotAhead
  }
  return {
    added: remaining.filter((start) => !kept.some((slot) => slot.startsAt.equals(start))),
    errors,
    remaining,
    removed: current.slots.filter((slot) => !kept.includes(slot)).map((slot) => slot.id),
  }
}

/**
 * The last day of voting: today or later, and before the nearest date still to come. Once a
 * proposed date has begun, which an extension allows, the first one no longer says where it ends.
 */
function checkDeadline(
  value: string,
  remaining: readonly Temporal.PlainDateTime[],
  at: Temporal.Instant,
): { deadline: Temporal.PlainDate } | { error: string } {
  let today = pragueDate(at)
  let deadline = plainDate(value)
  if (deadline === null) return { error: MESSAGES.deadlineMissing }
  if (Temporal.PlainDate.compare(deadline, today) < 0) return { error: MESSAGES.deadlinePast }
  let limit = extensionLimit(
    remaining.map((startsAt) => ({ startsAt })),
    today,
  )
  if (limit === null || Temporal.PlainDate.compare(deadline, limit) < 0) return { deadline }
  let hasBegun = remaining.some((start) => Temporal.Instant.compare(pragueInstant(start), at) <= 0)
  return {
    error: hasBegun ? MESSAGES.extensionAfterNearest(limit) : MESSAGES.deadlineAfterFirst(limit),
  }
}

/**
 * What saving `form` at `at` changes in the meeting as it is now, or why it may not. The locks are
 * checked before the fields: a form whose locks changed is drawn again, and its errors with it.
 */
export function planEdit(
  current: EditableMeeting,
  form: EditFormValues,
  at: Temporal.Instant,
): EditCheck {
  let { description, errors: textErrors, place, title } = checkTexts(form)
  let durationMinutes = form.drawn.hasVotes ? current.durationMinutes : durationOf(form)
  let dates = checkDates(current, form, durationMinutes ?? current.durationMinutes, at)

  let isChangingDates =
    dates.added.length > 0 ||
    dates.removed.length > 0 ||
    dates.errors.slotRows !== undefined ||
    durationMinutes === null
  let isLockedHidden = areVotesLockedHidden(current)
  let deadline = checkDeadline(form.deadline, dates.remaining, at)
  let deadlineError = 'error' in deadline ? deadline.error : undefined
  /* The errors that hold over the form drawn again. Hidden votes leave its dates as they were
     sent; otherwise the dates and the length are the meeting's again, and what depends on them is
     checked by the next save. */
  let locksChanged = (change: LockChange): EditCheck => {
    let errors: EditFormErrors = { ...textErrors }
    if (dates.errors.slotRows !== undefined) errors.slotRows = dates.errors.slotRows
    let isDeadlineWrong =
      deadlineError === MESSAGES.deadlineMissing || deadlineError === MESSAGES.deadlinePast
    if (deadlineError !== undefined && (change === 'votes-hidden' || isDeadlineWrong)) {
      errors.deadline = deadlineError
    }
    if (change === 'votes-hidden' && dates.errors.slots !== undefined) {
      errors.slots = dates.errors.slots
    }
    return { change, errors, status: 'locks-changed' }
  }
  if (form.drawn.hasVotes !== current.hasVotes && isChangingDates) {
    return locksChanged(current.hasVotes ? 'first-vote' : 'no-vote')
  }
  /* A locked choice sends nothing, so a form drawn with one asks for no change. */
  let areVotesVisible = areVotesLockedHidden(form.drawn)
    ? current.areVotesVisible
    : form.areVotesVisible
  if (isLockedHidden && areVotesVisible) return locksChanged('votes-hidden')

  let errors: EditFormErrors = { ...textErrors, ...dates.errors }
  if (durationMinutes === null) errors.duration = MESSAGES.durationOther
  if (deadlineError !== undefined) errors.deadline = deadlineError
  if (Object.keys(errors).length > 0 || durationMinutes === null || 'error' in deadline) {
    return { errors, status: 'refused' }
  }

  return {
    plan: {
      added: dates.added,
      areVotesVisible,
      deadline: deadline.deadline,
      description,
      durationMinutes,
      place,
      removed: dates.removed,
      title,
    },
    status: 'planned',
  }
}
