import type { TaskEventsRow } from '../data/schema.generated.ts'
import type { TaskContent } from './public/task-form.ts'

/** What happened to a task, one of the kinds its history knows. */
export type TaskEventKind = TaskEventsRow['kind']

/** The parts of a task an edit can change, in the order the form has them. */
export type EditedField = 'deadline' | 'description' | 'links' | 'title'

/**
 * What an event keeps beside its kind, as JSON in `task_events.detail`: what the history shows and
 * the task itself no longer holds. A kind that is not here keeps nothing.
 *
 * The solvers are the IDs of their rows in `people`: those who lost the task by the event.
 */
export type TaskEventDetails = {
  backlogged: { solverIds: string[] }
  cancelled: { reason: string | null; solverIds: string[] }
  created: { isReady: boolean }
  done: { result: string | null }
  edited: {
    changed: EditedField[]
    /** The day before and after, when it changed: `2026-12-15`, `null` for none. */
    deadline?: { from: string | null; to: string | null }
    /** The words before, each only when it changed; `null` for a task without a description. */
    previous: { description?: string | null; title?: string }
  }
  removed: { solverIds: string[] }
}

/** An event's kind with what it keeps. */
export type TaskEventContent =
  | {
      [Kind in keyof TaskEventDetails]: { detail: TaskEventDetails[Kind]; kind: Kind }
    }[keyof TaskEventDetails]
  | { detail: null; kind: Exclude<TaskEventKind, keyof TaskEventDetails> }

/** What an edit changed, as its event keeps it, or `null` for nothing. */
export function editedDetail(
  before: TaskContent,
  after: TaskContent,
): TaskEventDetails['edited'] | null {
  let links = (content: TaskContent) =>
    JSON.stringify(content.links.map(({ label, url }) => [label, url]))
  let detail: TaskEventDetails['edited'] = { changed: [], previous: {} }
  if (before.title !== after.title) {
    detail.changed.push('title')
    detail.previous.title = before.title
  }
  if (before.description !== after.description) {
    detail.changed.push('description')
    detail.previous.description = before.description
  }
  if (links(before) !== links(after)) detail.changed.push('links')
  if (before.dueOn !== after.dueOn) {
    detail.changed.push('deadline')
    detail.deadline = { from: before.dueOn, to: after.dueOn }
  }
  return detail.changed.length === 0 ? null : detail
}

/** The people an event took the task from. */
export function solversLostBy(event: TaskEventContent): readonly string[] {
  return event.detail !== null && 'solverIds' in event.detail ? event.detail.solverIds : []
}
