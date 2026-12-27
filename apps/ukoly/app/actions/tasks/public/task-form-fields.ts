import type { TaskFieldKey } from '../../../domain/public/task-form.ts'

/* The names and the ids the form of a task and the server that reads it share. */

/** Where a new task goes: the backlog, or straight to _K řešení_ (`15a`). */
export type Destination = 'backlog' | 'ready'

export const DESTINATION_FIELD = 'destination'

/** The form's one-time key: sent twice, it adds one task. */
export const FORM_KEY_FIELD = 'form-key'

/** The version of the task an edit was drawn with, to tell that somebody was first. */
export const VERSION_FIELD = 'version'

/** The place of a card dropped on the board, counted from 0, as the order mode's drag has it. */
export const TO_FIELD = 'to'

/** The ids of the tasks the column it was dropped into had, top to bottom, with commas. */
export const SEEN_FIELD = 'seen'

/** What came of a task, or why it is cancelled or deleted, in the dialog of each (`14a`, `14b`, `14d`). */
export const OUTCOME_FIELD = 'outcome'

/** Whom to take off a task, each by the `id` of their row, never by address (`14c`). */
export const SOLVER_FIELD = 'solver'

/** What a button sends as `intent` without the browser's runtime, to have the form drawn again. */
export const ADD_LINK_INTENT = 'add-link'

/** `remove-link-2`, the same of the card with this number. */
export function removeLinkIntent(number: number): string {
  return `remove-link-${number}`
}

/** The id of a field, which an error's link leads to. */
export function fieldId(key: TaskFieldKey): string {
  return `task-${key}`
}
