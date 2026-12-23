import { sql } from 'remix/data-table'

import { type OpenDatabase, openDatabase } from '../database.server.ts'

/** A database in memory with the tables of the jobs' runs, as an app's migration creates them. */
export async function jobsDatabase(): Promise<OpenDatabase> {
  let opened = openDatabase(':memory:')
  await opened.database.exec(sql`CREATE TABLE job_runs (
    id TEXT PRIMARY KEY NOT NULL,
    job TEXT NOT NULL CHECK (job <> ''),
    run_key TEXT NOT NULL UNIQUE,
    started_at TEXT NOT NULL,
    finished_at TEXT,
    interval_minutes INTEGER NOT NULL CHECK (interval_minutes > 0),
    outcome TEXT CHECK (outcome IS NULL OR outcome IN ('ok', 'failed')),
    error_text TEXT,
    summary TEXT,
    measurement TEXT,
    CHECK ((finished_at IS NULL) = (outcome IS NULL))
  ) STRICT`)
  await opened.database.exec(sql`CREATE TABLE job_starts (
    id TEXT PRIMARY KEY NOT NULL,
    job TEXT NOT NULL CHECK (job <> ''),
    start_key TEXT NOT NULL UNIQUE,
    requested_by_email TEXT NOT NULL,
    requested_by_name TEXT NOT NULL,
    requested_at TEXT NOT NULL,
    failed_at TEXT,
    run_key TEXT UNIQUE
  ) STRICT`)
  return opened
}
