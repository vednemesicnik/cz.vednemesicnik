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

export const links = table({
  name: 'links',
  columns: {
    id: column.text(),
    section_id: column.text().nullable(),
    label: column.text(),
    url: column.text(),
    description: column.text().nullable(),
    position: column.integer(),
    version: column.integer(),
    updated_by: column.text(),
    updated_at: column.text(),
    removed_at: column.text().nullable(),
  },
})

export type LinksRow = TableRow<typeof links>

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

export const sections = table({
  name: 'sections',
  columns: {
    id: column.text(),
    name: column.text(),
    group_email: column.text(),
    position: column.integer(),
    keeps_content: column.boolean(),
    created_at: column.text(),
  },
})

export type SectionsRow = TableRow<typeof sections>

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

export const sourceAnswers = table({
  name: 'source_answers',
  columns: {
    email: column.text(),
    source: column.text(),
    cards: column.text(),
    received_at: column.text(),
  },
  primaryKey: ['email', 'source'],
})

export type SourceAnswersRow = TableRow<typeof sourceAnswers>
