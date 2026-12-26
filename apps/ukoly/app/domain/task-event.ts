import type { TaskEventsRow } from '../data/schema.generated.ts'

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

/** The people an event took the task from. */
export function solversLostBy(event: TaskEventContent): readonly string[] {
  return event.detail !== null && 'solverIds' in event.detail ? event.detail.solverIds : []
}
