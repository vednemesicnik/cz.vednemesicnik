import { type DetailTexts, textsNotIn } from './detail-texts.ts'
import { changedDetails } from './details-change.ts'
import { followMeeting, hasStart, keptRows } from './drawn-edit.ts'
import type { EditableMeeting, EditFormValues } from './meeting-edit.ts'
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

/** The starts the organiser typed into the rows and the meeting does not have. */
function typedStarts(current: EditableMeeting, form: EditFormValues): Temporal.PlainDateTime[] {
  let stored = current.slots.map((slot) => slot.startsAt)
  return keptRows(current, form)
    .map(({ row }) => rowStart(row))
    .filter((start) => start !== null)
    .filter((start) => !hasStart(stored, start))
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
    return current.slots.some((slot) => hasStart(form.removedStarts, slot.startsAt))
  }
  return current.slots.some(
    (slot) =>
      hasStart(form.drawn.values.starts, slot.startsAt) &&
      !starts.some((start) => start?.equals(slot.startsAt)),
  )
}

/** Whether `form` holds any change that is not in the meeting, an emptied text included. */
export function hasUnsavedChange(current: EditableMeeting, form: EditFormValues): boolean {
  let followed = followMeeting(current, form)
  return (
    Object.keys(changedTexts(current, form)).length > 0 ||
    hasDateChange(current, form) ||
    durationOf(followed) !== current.durationMinutes ||
    plainDate(followed.deadline)?.equals(current.deadline) !== true ||
    followed.areVotesVisible !== current.areVotesVisible
  )
}
