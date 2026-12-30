/* Written by `pnpm db:types` from the migrations in db/migrations, never by hand. */
import { column, table, type TableRow } from 'remix/data-table'

export const administrators = table({
  name: 'administrators',
  columns: {
    id: column.text(),
    email: column.text(),
    added_by: column.text().nullable(),
    added_at: column.text(),
  },
})

export type AdministratorsRow = TableRow<typeof administrators>

export const boards = table({
  name: 'boards',
  columns: {
    id: column.text(),
    key: column.text(),
    name: column.text(),
    group_email: column.text(),
    next_number: column.integer(),
    created_by: column.text(),
    created_at: column.text(),
    closed_at: column.text().nullable(),
  },
})

export type BoardsRow = TableRow<typeof boards>

export const deletedTasks = table({
  name: 'deleted_tasks',
  columns: {
    id: column.text(),
    board_id: column.text(),
    number: column.integer(),
    deleted_by: column.text(),
    reason: column.text(),
    deleted_at: column.text(),
  },
})

export type DeletedTasksRow = TableRow<typeof deletedTasks>

export const people = table({
  name: 'people',
  columns: {
    id: column.text(),
    email: column.text(),
    display_name: column.text().nullable(),
    first_seen_at: column.text(),
  },
})

export type PeopleRow = TableRow<typeof people>

export const sessions = table({
  name: 'sessions',
  columns: {
    id: column.text(),
    email: column.text().nullable(),
    data: column.text(),
    created_at: column.text(),
    expires_at: column.text(),
    last_seen_at: column.text(),
  },
})

export type SessionsRow = TableRow<typeof sessions>

export const settingsChanges = table({
  name: 'settings_changes',
  columns: {
    id: column.text(),
    at: column.text(),
    person_id: column.text(),
    field: column.text(),
    old_value: column.text().nullable(),
    new_value: column.text().nullable(),
  },
})

export type SettingsChangesRow = TableRow<typeof settingsChanges>

export const solvers = table({
  name: 'solvers',
  columns: {
    task_id: column.text(),
    person_id: column.text(),
    taken_at: column.text(),
  },
  primaryKey: ['task_id', 'person_id'],
})

export type SolversRow = TableRow<typeof solvers>

export const taskEvents = table({
  name: 'task_events',
  columns: {
    id: column.text(),
    task_id: column.text(),
    kind: column.enum([
      'created',
      'edited',
      'readied',
      'backlogged',
      'taken',
      'let_go',
      'removed',
      'started',
      'stopped',
      'done',
      'reopened',
      'cancelled',
      'restored',
    ] as const),
    person_id: column.text(),
    detail: column.text().nullable(),
    at: column.text(),
  },
})

export type TaskEventsRow = TableRow<typeof taskEvents>

export const taskLinks = table({
  name: 'task_links',
  columns: {
    id: column.text(),
    task_id: column.text(),
    position: column.integer(),
    url: column.text(),
    label: column.text().nullable(),
  },
})

export type TaskLinksRow = TableRow<typeof taskLinks>

export const tasks = table({
  name: 'tasks',
  columns: {
    id: column.text(),
    board_id: column.text(),
    number: column.integer(),
    title: column.text(),
    description: column.text().nullable(),
    due_on: column.text().nullable(),
    position: column.integer().nullable(),
    created_by: column.text(),
    created_at: column.text(),
    form_hash: column.text(),
    ready_at: column.text().nullable(),
    started_at: column.text().nullable(),
    done_at: column.text().nullable(),
    done_note: column.text().nullable(),
    cancelled_at: column.text().nullable(),
    cancel_reason: column.text().nullable(),
    version: column.integer(),
  },
})

export type TasksRow = TableRow<typeof tasks>
