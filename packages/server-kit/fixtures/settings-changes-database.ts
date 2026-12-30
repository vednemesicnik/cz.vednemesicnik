import { sql } from 'remix/data-table'

import { type OpenDatabase, openDatabase } from '../database.server.ts'

/** A database in memory with the changes of Settings and the people they name, as an app's migrations create them. */
export async function settingsChangesDatabase(): Promise<OpenDatabase> {
  let opened = openDatabase(':memory:')
  await opened.database.exec(sql`CREATE TABLE people (
    id TEXT PRIMARY KEY NOT NULL,
    email TEXT NOT NULL UNIQUE,
    display_name TEXT
  ) STRICT`)
  await opened.database.exec(sql`CREATE TABLE settings_changes (
    id TEXT PRIMARY KEY NOT NULL,
    at TEXT NOT NULL,
    person_id TEXT NOT NULL REFERENCES people (id),
    field TEXT NOT NULL CHECK (field <> ''),
    old_value TEXT,
    new_value TEXT,
    CHECK (old_value IS NOT new_value)
  ) STRICT`)
  return opened
}

/** Adds a person, named by an ID a test can read. */
export async function addPerson(
  { database }: Pick<OpenDatabase, 'database'>,
  id: string,
  email: string,
  displayName: string | null,
): Promise<void> {
  await database.exec(
    sql`INSERT INTO people (id, email, display_name) VALUES (${id}, ${email}, ${displayName})`,
  )
}
