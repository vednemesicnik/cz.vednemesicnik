import type { Database, DataManipulationResult } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { oneAtATime } from '../database.server.ts'
import { readRow } from '../row-reader.server.ts'
import { parseStamp, stamp } from '../stamp.ts'
import {
  type JobRunRecord,
  type JobStateFacts,
  RUN_LIMIT_MINUTES,
  type StartedBy,
} from './job-run.ts'

/*
 * The runs of an app's background jobs (`14d`). A run opens with the interval the job runs at and
 * closes with its outcome; the app knows a job only from these. A start by hand (`14e`) is a
 * request the run redeems with its `startKey`, which makes that run the starter's. The app's
 * migration creates the tables:
 *
 *   CREATE TABLE job_runs (
 *     id TEXT PRIMARY KEY NOT NULL,
 *     job TEXT NOT NULL CHECK (job <> ''),
 *     run_key TEXT NOT NULL UNIQUE,
 *     started_at TEXT NOT NULL,
 *     finished_at TEXT,
 *     interval_minutes INTEGER NOT NULL CHECK (interval_minutes > 0),
 *     outcome TEXT CHECK (outcome IS NULL OR outcome IN ('ok', 'failed')),
 *     error_text TEXT,
 *     summary TEXT,
 *     CHECK ((finished_at IS NULL) = (outcome IS NULL))
 *   ) STRICT;
 *   CREATE INDEX job_runs_by_job ON job_runs (job, started_at);
 *   CREATE TABLE job_starts (
 *     id TEXT PRIMARY KEY NOT NULL,
 *     job TEXT NOT NULL CHECK (job <> ''),
 *     start_key TEXT NOT NULL UNIQUE,
 *     requested_by_email TEXT NOT NULL,
 *     requested_by_name TEXT NOT NULL,
 *     requested_at TEXT NOT NULL,
 *     failed_at TEXT,
 *     run_key TEXT UNIQUE
 *   ) STRICT;
 *   CREATE INDEX job_starts_by_job ON job_starts (job, requested_at);
 *
 * `job_runs` of an app that measures its runs (`run-meter.server.ts`) also has `measurement TEXT`.
 */
export type JobRunStore = {
  /**
   * Opens a run under its key, `false` with nothing opened when its `startKey` is not an unredeemed
   * start of that job: a key opens one run at most.
   */
  start(run: {
    at: Temporal.Instant
    intervalMinutes: number
    job: string
    runKey: string
    startKey?: string
  }): Promise<boolean>
  /**
   * Records a start by hand under its key, `false` with nothing recorded while another start of
   * that job requested since `pendingSince` waits for its run.
   */
  requestStart(start: {
    at: Temporal.Instant
    by: StartedBy
    job: string
    pendingSince: Temporal.Instant
    startKey: string
  }): Promise<boolean>
  /** Marks a start that opened no run: it no longer waits for one. */
  markStartFailed(startKey: string, at: Temporal.Instant): Promise<void>
  /** When the start of that job that still waits for its run was requested, since that moment. */
  pendingStart(job: string, since: Temporal.Instant): Promise<Temporal.Instant | null>
  /** The job's latest run its schedule started, not a start by hand. */
  latestScheduled(job: string): Promise<JobRunRecord | null>
  /**
   * What the job's tag is read from (`jobState`): its latest run, its latest scheduled run, and a
   * start by hand that has waited for its run less than a run can last.
   */
  snapshot(job: string, now: Temporal.Instant): Promise<JobSnapshot>
  /** Closes the run of that job and key; `false` for one that is not open. */
  finish(
    job: string,
    runKey: string,
    result: {
      at: Temporal.Instant
      error: string | null
      /** What the run cost the process, as JSON; only where the app's table has the column. */
      measurement?: string
      outcome: 'failed' | 'ok'
      summary?: string | null
    },
  ): Promise<boolean>
  /** The job's latest run, finished or not. */
  latest(job: string): Promise<JobRunRecord | null>
  /** The job's latest run that ended without an error, however it was started. */
  latestSucceeded(job: string): Promise<JobRunRecord | null>
  /** The job's latest runs, finished or not, the newest first, at most `limit` of them. */
  latestRuns(job: string, limit: number): Promise<JobRunRecord[]>
  /** The job's runs started since then, the newest first (`14e`). */
  history(job: string, since: Temporal.Instant): Promise<JobRunRecord[]>
  /**
   * Deletes the job's runs started before then, with who started them by hand. Its latest run and
   * its latest scheduled one stay, since the job's tag is read from them, and so does the latest
   * one without an error, since a page may say when the job last did its work.
   */
  prune(job: string, before: Temporal.Instant): Promise<void>
}

export type JobSnapshot = Required<JobStateFacts> & { latest: JobRunRecord | null }

function recordOf(row: Record<string, unknown>): JobRunRecord {
  let run = readRow('job_runs', row)
  let start = readRow('job_starts', row)
  let outcome = run.optionalText('outcome')
  let email = start.optionalText('requested_by_email')
  let name = start.optionalText('requested_by_name')
  return {
    error: run.optionalText('error_text'),
    /* A time that cannot be read is a run that has not finished: once overdue it shows as failed,
       where an error would take down every page with the banner of failing jobs. */
    finishedAt: parseStamp(run.optionalText('finished_at')),
    intervalMinutes: run.integer('interval_minutes'),
    /* An outcome this version does not know, such as one a later version wrote before a rollback,
       is left out, so the run stays readable. It then shows as one that ended without an error. */
    outcome: outcome === 'ok' || outcome === 'failed' ? outcome : null,
    /* Unlike the end, never guessed: without the run, an app that starts its own jobs would take
       the job for one that has not run and start it again. */
    startedAt: run.stamp('started_at'),
    startedBy: email !== null && name !== null ? { email, name } : null,
    summary: run.optionalText('summary'),
  }
}

function firstRecordOf(result: DataManipulationResult): JobRunRecord | null {
  let row = result.rows?.[0]
  return row === undefined ? null : recordOf(row)
}

/* A run with the start by hand that opened it, if one did. */
const RUN_COLUMNS = sql`SELECT r.started_at, r.interval_minutes, r.finished_at, r.outcome, r.error_text,
    r.summary, s.requested_by_email, s.requested_by_name
  FROM job_runs r LEFT JOIN job_starts s ON s.run_key = r.run_key`

/** @param options.newId Makes a new row's ID, as the app makes its own. */
export function createJobRunStore(
  database: Database,
  { newId }: { newId: () => string },
): JobRunStore {
  let store: JobRunStore = {
    start(run) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (run.startKey !== undefined) {
            let redeemed = await transaction.exec(
              sql`UPDATE job_starts SET run_key = ${run.runKey}
                WHERE job = ${run.job} AND start_key = ${run.startKey} AND run_key IS NULL`,
            )
            if ((redeemed.affectedRows ?? 0) !== 1) return false
          }
          await transaction.exec(
            sql`INSERT INTO job_runs (id, job, run_key, started_at, interval_minutes)
              VALUES (${newId()}, ${run.job}, ${run.runKey}, ${stamp(run.at)},
                ${run.intervalMinutes})`,
          )
          return true
        }),
      )
    },

    async requestStart(start) {
      let inserted = await oneAtATime(database, () =>
        database.exec(
          sql`INSERT INTO job_starts (id, job, start_key, requested_by_email, requested_by_name,
              requested_at)
            SELECT ${newId()}, ${start.job}, ${start.startKey}, ${start.by.email},
              ${start.by.name}, ${stamp(start.at)}
            WHERE NOT EXISTS (
              SELECT 1 FROM job_starts
              WHERE job = ${start.job} AND run_key IS NULL AND failed_at IS NULL
                AND requested_at >= ${stamp(start.pendingSince)}
            )`,
        ),
      )
      return (inserted.affectedRows ?? 0) === 1
    },

    async markStartFailed(startKey, at) {
      await oneAtATime(database, () =>
        database.exec(
          sql`UPDATE job_starts SET failed_at = ${stamp(at)}
            WHERE start_key = ${startKey} AND run_key IS NULL`,
        ),
      )
    },

    async pendingStart(job, since) {
      let result = await database.exec(
        sql`SELECT requested_at FROM job_starts
            WHERE job = ${job} AND run_key IS NULL AND failed_at IS NULL
              AND requested_at >= ${stamp(since)}
            ORDER BY requested_at DESC, rowid DESC LIMIT 1`,
      )
      let row = result.rows?.[0]
      return row === undefined ? null : readRow('job_starts', row).stamp('requested_at')
    },

    async snapshot(job, now) {
      let [latest, scheduled, pendingStartAt] = await Promise.all([
        store.latest(job),
        store.latestScheduled(job),
        store.pendingStart(job, now.subtract({ minutes: RUN_LIMIT_MINUTES })),
      ])
      return { latest, pendingStartAt, scheduled }
    },

    async latestScheduled(job) {
      let result = await database.exec(
        sql`${RUN_COLUMNS} WHERE r.job = ${job} AND s.id IS NULL
            ORDER BY r.started_at DESC, r.rowid DESC LIMIT 1`,
      )
      return firstRecordOf(result)
    },

    async finish(job, runKey, result) {
      let measurement =
        result.measurement === undefined ? sql`` : sql`, measurement = ${result.measurement}`
      let updated = await oneAtATime(database, () =>
        database.exec(
          sql`UPDATE job_runs SET finished_at = ${stamp(result.at)}, outcome = ${result.outcome},
              error_text = ${result.error === null ? null : result.error.slice(0, 2000)},
              summary = ${result.summary ?? null}${measurement}
            WHERE job = ${job} AND run_key = ${runKey} AND finished_at IS NULL`,
        ),
      )
      return (updated.affectedRows ?? 0) === 1
    },

    async latest(job) {
      let result = await database.exec(
        sql`${RUN_COLUMNS} WHERE r.job = ${job} ORDER BY r.started_at DESC, r.rowid DESC LIMIT 1`,
      )
      return firstRecordOf(result)
    },

    async latestSucceeded(job) {
      let result = await database.exec(
        sql`${RUN_COLUMNS} WHERE r.job = ${job} AND r.outcome = 'ok'
            ORDER BY r.started_at DESC, r.rowid DESC LIMIT 1`,
      )
      return firstRecordOf(result)
    },

    async latestRuns(job, limit) {
      let result = await database.exec(
        sql`${RUN_COLUMNS} WHERE r.job = ${job}
            ORDER BY r.started_at DESC, r.rowid DESC LIMIT ${limit}`,
      )
      return (result.rows ?? []).map(recordOf)
    },

    async history(job, since) {
      let result = await database.exec(
        sql`${RUN_COLUMNS} WHERE r.job = ${job} AND r.started_at >= ${stamp(since)}
            ORDER BY r.started_at DESC, r.rowid DESC`,
      )
      return (result.rows ?? []).map(recordOf)
    },

    async prune(job, before) {
      await oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          await transaction.exec(
            sql`DELETE FROM job_runs
              WHERE job = ${job} AND started_at < ${stamp(before)}
                AND id IS NOT (SELECT id FROM job_runs WHERE job = ${job}
                  ORDER BY started_at DESC, rowid DESC LIMIT 1)
                AND id IS NOT (SELECT id FROM job_runs WHERE job = ${job} AND outcome = 'ok'
                  ORDER BY started_at DESC, rowid DESC LIMIT 1)
                AND id IS NOT (SELECT r.id FROM job_runs r
                  LEFT JOIN job_starts s ON s.run_key = r.run_key
                  WHERE r.job = ${job} AND s.id IS NULL
                  ORDER BY r.started_at DESC, r.rowid DESC LIMIT 1)`,
          )
          await transaction.exec(
            sql`DELETE FROM job_starts
              WHERE job = ${job} AND requested_at < ${stamp(before)}
                AND NOT EXISTS (SELECT 1 FROM job_runs WHERE run_key = job_starts.run_key)`,
          )
        }),
      )
    },
  }
  return store
}
