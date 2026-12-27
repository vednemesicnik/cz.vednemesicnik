import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'

import { solversLostBy, type TaskEventContent, type TaskEventKind } from '../domain/task-event.ts'
import { stamp } from '../domain/time.ts'
import { people, taskEvents } from './schema.generated.ts'

/** One line of a task's history, with its people by name. */
export type TaskEvent = TaskEventContent & {
  at: Temporal.Instant
  /** Who did it, by the name Google last gave or else by address. */
  by: string
  id: string
  /** Who had the task and lost it by this, by name. */
  lostBy: string[]
}

const KINDS: readonly TaskEventKind[] = [
  'backlogged',
  'cancelled',
  'created',
  'done',
  'edited',
  'let_go',
  'readied',
  'removed',
  'reopened',
  'restored',
  'started',
  'stopped',
  'taken',
]

/**
 * Writes an event of a task's history. `transaction` is the one the change itself is made in, so
 * neither is ever kept without the other.
 */
export async function recordTaskEvent(
  transaction: Database,
  taskId: string,
  personId: string,
  { detail, kind }: TaskEventContent,
  when: Temporal.Instant,
): Promise<void> {
  await transaction.create(taskEvents, {
    at: stamp(when),
    detail: detail === null ? null : JSON.stringify(detail),
    id: newRowId(),
    kind,
    person_id: personId,
    task_id: taskId,
  })
}

/** The history of a task, the newest first. */
export async function taskHistory(database: Database, taskId: string): Promise<TaskEvent[]> {
  let result = await database.exec(
    sql`SELECT task_events.*, people.display_name AS person_name, people.email AS person_email
      FROM task_events JOIN people ON people.id = task_events.person_id
      WHERE task_events.task_id = ${taskId}
      ORDER BY task_events.at DESC, task_events.rowid DESC`,
  )
  let events = (result.rows ?? []).map((joined) => {
    let row = readRow('task_events', joined)
    let detail = row.optionalText('detail')
    /* `recordTaskEvent` alone writes the column, from the same type. */
    let content = {
      detail: detail === null ? null : JSON.parse(detail),
      kind: row.oneOf('kind', KINDS),
    } as TaskEventContent
    return {
      ...content,
      at: row.stamp('at'),
      by: row.optionalText('person_name') || row.text('person_email'),
      id: row.text('id'),
    }
  })

  /* Few events take a task from anybody, so their people are read only when one did. */
  let names = new Map<string, string>()
  for (let id of new Set(events.flatMap((event) => solversLostBy(event)))) {
    let person = await database.find(people, id)
    if (person !== null) names.set(id, person.display_name || person.email)
  }
  return events.map((event) => ({
    ...event,
    lostBy: solversLostBy(event).flatMap((id) => names.get(id) ?? []),
  }))
}
