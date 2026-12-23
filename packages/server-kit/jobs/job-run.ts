/**
 * The runs of a background job as an app knows them: only from what was recorded of each. The next
 * run follows from the job's `ExactTimes` and is never shown once it has passed.
 */

import { type ExactTimes, isPastMakingUp, nextTime } from './job-schedule.ts'

export type JobRun = {
  intervalMinutes: number
  startedAt: Temporal.Instant
}

export type JobHealth =
  /** _Zatím se neohlásila_: no run reported since the app was deployed. */
  | { kind: 'never' }
  /** _Neběží_: the job missed its time twice, or the limit for making up for it. */
  | { kind: 'stopped'; lastStartedAt: Temporal.Instant }
  /** Running on its schedule. `next` is `null` once it has passed. */
  | { kind: 'running'; lastStartedAt: Temporal.Instant; next: Temporal.Instant | null }

/** Who started a run by hand (`14e`), as they were signed in. */
export type StartedBy = { email: string; name: string }

/** A run as its job reported it: open until the job says how it ended. */
export type JobRunRecord = JobRun & {
  error: string | null
  finishedAt: Temporal.Instant | null
  outcome: 'failed' | 'ok' | null
  /** Who started it by hand; absent or `null` for a run its schedule started. */
  startedBy?: StartedBy | null
  /** What the run reported beyond its outcome, as JSON in the job's own shape (`14e`). */
  summary: string | null
}

/**
 * What decides a job's tag beside its latest run. A run started by hand says nothing about the
 * schedule, so _Neběží_ and the next run come from the latest scheduled run alone; a start that
 * waits for its run makes the job _Běží_ from the moment it was asked for (`14d`).
 */
export type JobStateFacts = {
  pendingStartAt?: Temporal.Instant | null
  /** The latest run its schedule started; when absent, `latest` is taken as one. */
  scheduled?: JobRun | null
}

/** The tag of a job in `14d`, from its latest run. */
export type JobState =
  /** _Zatím se neohlásila_. */
  | { kind: 'never' }
  /** _Neběží_: as `JobHealth` has it, whatever the last run did. */
  | { kind: 'stopped'; lastStartedAt: Temporal.Instant }
  /** _Běží_: a run is open and still within its time, or a start by hand waits for its run. */
  | { kind: 'running'; startedAt: Temporal.Instant }
  /**
   * _S chybou_: the run reported a failure (`isUnreported` false), or stayed open past the time a
   * run can last, so it ended without saying how.
   */
  | {
      isUnreported: boolean
      kind: 'failed'
      lastStartedAt: Temporal.Instant
      next: Temporal.Instant | null
    }
  /** _V pořádku_. */
  | { kind: 'ok'; lastStartedAt: Temporal.Instant; next: Temporal.Instant | null }

/**
 * Every job ends its own work within this, so a run still open this long after its start ended
 * without saying how: the process died in it.
 */
export const RUN_LIMIT_MINUTES = 10

/** How long after its time a job may still be about to start. */
const GRACE_MINUTES = 5

/**
 * How the job keeps its schedule, read from its latest scheduled run. It is _Neběží_ once the
 * second of its times after that run has passed without another: after the first, the app still
 * makes up for the one it missed. A job that is made up for only within a limit is _Neběží_ once
 * that has passed, since nothing happens until its next time.
 */
export function jobHealth(
  latest: JobRun | null,
  now: Temporal.Instant,
  times: ExactTimes,
): JobHealth {
  if (latest === null) return { kind: 'never' }
  let next = nextTime(times, latest.startedAt)
  let second = nextTime(times, next)
  let graced = now.subtract({ minutes: GRACE_MINUTES })
  if (Temporal.Instant.compare(graced, second) > 0 || isPastMakingUp(times, next, graced)) {
    return { kind: 'stopped', lastStartedAt: latest.startedAt }
  }
  return {
    kind: 'running',
    lastStartedAt: latest.startedAt,
    next: Temporal.Instant.compare(now, next) > 0 ? null : next,
  }
}

/** A run still open past the time a run can last. */
export function isOverdue(run: JobRunRecord, now: Temporal.Instant): boolean {
  let limit = run.startedAt.add({ minutes: RUN_LIMIT_MINUTES })
  return run.finishedAt === null && Temporal.Instant.compare(now, limit) > 0
}

/**
 * The job's tag (`14d`). A run under way or a start waiting for its run is _Běží_. Otherwise
 * _Neběží_ wins over what the last run did, as `jobHealth()` decides it from the latest scheduled
 * run; the next run is the same one, and _S chybou_ keeps it for the detail (`14e`). A job only ever
 * started by hand has none and is never _Neběží_.
 */
export function jobState(
  latest: JobRunRecord | null,
  now: Temporal.Instant,
  schedule: ExactTimes,
  facts: JobStateFacts = {},
): JobState {
  if (latest !== null && latest.finishedAt === null && !isOverdue(latest, now)) {
    return { kind: 'running', startedAt: latest.startedAt }
  }
  let pendingStartAt = facts.pendingStartAt ?? null
  if (pendingStartAt !== null) return { kind: 'running', startedAt: pendingStartAt }
  if (latest === null) return { kind: 'never' }
  let health = jobHealth(facts.scheduled === undefined ? latest : facts.scheduled, now, schedule)
  /* _Neběží_ is the schedule's, and so is its time: the last run it started. */
  if (health.kind === 'stopped') return health
  let next = health.kind === 'running' ? health.next : null
  if (latest.finishedAt === null || latest.outcome === 'failed') {
    return {
      isUnreported: latest.finishedAt === null,
      kind: 'failed',
      lastStartedAt: latest.startedAt,
      next,
    }
  }
  return { kind: 'ok', lastStartedAt: latest.startedAt, next }
}

/** Runs in a row that failed before the banner over the screens shows (`14d`): one is not enough. */
export const FAILURES_FOR_BANNER = 2

/**
 * Whether the job's latest runs that ended all failed, `FAILURES_FOR_BANNER` of them (`14d`,
 * _S chybou_): reported `failed`, or open past the time a run can last. `runs` come newest first.
 * A run still within its time is skipped, so the banner holds while the next attempt runs instead
 * of going for its minute and coming back when it fails too.
 */
export function isFailingRepeatedly(runs: readonly JobRunRecord[], now: Temporal.Instant): boolean {
  let ended = runs.filter((run) => run.finishedAt !== null || isOverdue(run, now))
  let latest = ended.slice(0, FAILURES_FOR_BANNER)
  return (
    latest.length === FAILURES_FOR_BANNER &&
    latest.every((run) => run.finishedAt === null || run.outcome === 'failed')
  )
}

/**
 * Whether the job stands in the banner over every editor screen (`14i`): its latest runs failed
 * twice in a row, or it is _Neběží_. `runs` come newest first. _Neběží_ is read from `scheduled`,
 * the latest run its schedule started, or else the first such run in `runs`: a run by hand mends no
 * schedule. A job that never ran stays out, or a new one would raise the banner before its first time
 * (`r1oqllvb`).
 */
export function isInJobsBanner(
  runs: readonly JobRunRecord[],
  now: Temporal.Instant,
  rules: {
    isAlarm?: (run: JobRunRecord) => boolean
    scheduled?: JobRun | null
    schedule: ExactTimes
  },
): boolean {
  let scheduled =
    rules.scheduled === undefined
      ? (runs.find((run) => (run.startedBy ?? null) === null) ?? null)
      : rules.scheduled
  if (jobHealth(scheduled, now, rules.schedule).kind === 'stopped') return true
  if (rules.isAlarm === undefined) return isFailingRepeatedly(runs, now)
  /* A job with its own rule stands in the banner from the first run that alarms (`14i`). */
  let latest = runs.find((run) => run.finishedAt !== null || isOverdue(run, now))
  return latest !== undefined && rules.isAlarm(latest)
}
