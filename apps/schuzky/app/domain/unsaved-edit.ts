import { type DetailTexts, textsNotIn } from './detail-texts.ts'
import { changedDetails } from './details-change.ts'
import { areVotesLockedHidden, type EditableMeeting, type EditFormValues } from './meeting-edit.ts'
import { durationOf, plainDate, rowStart } from './meeting-form.ts'

/*
 * What an edit of a voting meeting that can be saved no more leaves unsaved (`14n`). Something is
 * unsaved when the organiser changed it in the form and the meeting does not have it: a value
 * another tab has changed since the form was drawn is nobody's unsaved change.
 */

/** What was typed and is not in the meeting, for the page to show. */
export type UnsavedTexts = DetailTexts & {
  /** The dates the meeting does not have, in time order. */
  starts: Temporal.PlainDateTime[]
}

function changedTexts(current: EditableMeeting, form: EditFormValues): DetailTexts {
  let { description, place, title } = form
  return changedDetails(current, { description, drawn: form.drawn.values.texts, place, title })
}

/** The starts in the rows that neither the meeting has nor the form was drawn with. */
function typedStarts(current: EditableMeeting, form: EditFormValues): Temporal.PlainDateTime[] {
  let known = [...current.slots.map((slot) => slot.startsAt), ...form.drawn.values.starts]
  return form.slots
    .map(rowStart)
    .filter((start) => start !== null)
    .filter((start) => !known.some((one) => one.equals(start)))
}

/** The texts and dates of `form` that the organiser typed, an emptied text left out. */
export function unsavedTexts(current: EditableMeeting, form: EditFormValues): UnsavedTexts {
  return {
    ...textsNotIn(current, changedTexts(current, form)),
    starts: typedStarts(current, form).sort(Temporal.PlainDateTime.compare),
  }
}

function hasDateChange(current: EditableMeeting, form: EditFormValues): boolean {
  let starts = form.slots.map(rowStart)
  /* A row that holds only a day or a time is something typed as well. */
  if (starts.includes(null) || typedStarts(current, form).length > 0) return true
  if (form.drawn.hasVotes) {
    return current.slots.some((slot) => form.removedSlots.includes(slot.id))
  }
  /* A date is known by its start too: a change of the length gives every date a new id. */
  let wasDrawn = (slot: EditableMeeting['slots'][number]) =>
    form.drawn.slotIds.includes(slot.id) ||
    form.drawn.values.starts.some((start) => start.equals(slot.startsAt))
  return current.slots.some(
    (slot) => wasDrawn(slot) && !starts.some((start) => start?.equals(slot.startsAt)),
  )
}

function hasDurationChange(current: EditableMeeting, form: EditFormValues): boolean {
  /* After the first vote the length is a line of text and is not sent. */
  if (form.drawn.hasVotes) return false
  let minutes = durationOf(form)
  return minutes !== current.durationMinutes && minutes !== form.drawn.values.durationMinutes
}

function hasDeadlineChange(current: EditableMeeting, form: EditFormValues): boolean {
  let deadline = plainDate(form.deadline)
  if (deadline === null) return true
  let drawn = form.drawn.values.deadline
  return !deadline.equals(current.deadline) && (drawn === undefined || !deadline.equals(drawn))
}

function hasVisibilityChange(current: EditableMeeting, form: EditFormValues): boolean {
  /* A locked choice sends nothing. */
  if (areVotesLockedHidden(form.drawn)) return false
  return (
    form.areVotesVisible !== form.drawn.values.areVotesVisible &&
    form.areVotesVisible !== current.areVotesVisible
  )
}

/** Whether `form` holds any change that is not in the meeting, an emptied text included. */
export function hasUnsavedChange(current: EditableMeeting, form: EditFormValues): boolean {
  return (
    Object.keys(changedTexts(current, form)).length > 0 ||
    hasDateChange(current, form) ||
    hasDurationChange(current, form) ||
    hasDeadlineChange(current, form) ||
    hasVisibilityChange(current, form)
  )
}
