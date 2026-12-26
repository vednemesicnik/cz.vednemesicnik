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
