/* Written by `pnpm db:types` from the migrations in db/migrations, never by hand. */
import { column as c, table, type TableRow } from 'remix/data-table'

export const administrators = table({
  name: 'administrators',
  columns: {
    id: c.text(),
    email: c.text(),
    added_by: c.text().nullable(),
    added_at: c.text(),
  },
})

export type AdministratorsRow = TableRow<typeof administrators>

export const links = table({
  name: 'links',
  columns: {
    id: c.text(),
    section_id: c.text().nullable(),
    label: c.text(),
    url: c.text(),
    description: c.text().nullable(),
    position: c.integer(),
    version: c.integer(),
    updated_by: c.text(),
    updated_at: c.text(),
    removed_at: c.text().nullable(),
  },
})

export type LinksRow = TableRow<typeof links>

export const people = table({
  name: 'people',
  columns: {
    email: c.text(),
    display_name: c.text().nullable(),
    last_seen_at: c.text(),
  },
  primaryKey: ['email'],
})

export type PeopleRow = TableRow<typeof people>

export const sections = table({
  name: 'sections',
  columns: {
    id: c.text(),
    name: c.text(),
    group_email: c.text(),
    position: c.integer(),
    keeps_content: c.boolean(),
    created_at: c.text(),
  },
})

export type SectionsRow = TableRow<typeof sections>

export const sessions = table({
  name: 'sessions',
  columns: {
    id: c.text(),
    email: c.text().nullable(),
    data: c.text(),
    created_at: c.text(),
    expires_at: c.text(),
    last_seen_at: c.text(),
  },
})

export type SessionsRow = TableRow<typeof sessions>

export const sourceAnswers = table({
  name: 'source_answers',
  columns: {
    email: c.text(),
    source: c.text(),
    cards: c.text(),
    received_at: c.text(),
  },
  primaryKey: ['email', 'source'],
})

export type SourceAnswersRow = TableRow<typeof sourceAnswers>
