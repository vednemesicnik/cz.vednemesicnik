import type { Job } from './job.ts'
import type { ExactTimes } from './job-schedule.ts'

/** A job an app runs in its own process, at the times it keeps (`job-runner.server.ts`). */
export type ScheduledJob<Key extends string = string> = Job & {
  key: Key
  /**
   * How long after its start a scheduled run the process died in is taken up again. Only a job that
   * can run twice without doing anything twice has it; the others wait for their next time.
   */
  resumesAfter?: Temporal.Duration
  schedule: ExactTimes
}

/** What a run that did not throw says of itself, for its record. */
export type JobReport = {
  /** Why the run counts as failed although it went through; `null` when it did not fail. */
  error: string | null
  /** What the job's own words on the page are made of (`job_runs.summary`). */
  summary: string | null
}

/** What each job does in one run, handed the moment it started; a throw is a failed run. */
export type JobWork<Key extends string = string> = Readonly<
  Record<Key, (at: Temporal.Instant) => Promise<JobReport | undefined>>
>
