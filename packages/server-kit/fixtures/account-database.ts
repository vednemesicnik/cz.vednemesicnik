import { sql } from 'remix/data-table'

import { type OpenDatabase, openDatabase } from '../database.server.ts'

/** A database in memory with the table of an app's account, as an app's migration creates it. */
export async function accountDatabase(): Promise<OpenDatabase> {
  let opened = openDatabase(':memory:')
  await opened.database.exec(sql`CREATE TABLE app_account (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    email TEXT NOT NULL,
    refresh_token TEXT NOT NULL,
    connected_at TEXT NOT NULL,
    connected_by TEXT NOT NULL,
    disconnected_at TEXT
  ) STRICT`)
  return opened
}
