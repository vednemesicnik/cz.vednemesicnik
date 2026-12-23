import * as assert from '../assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import type { OpenDatabase } from '../database.server.ts'
import { jobsDatabase } from '../fixtures/jobs-database.ts'
import { newRowId } from '../row-id.server.ts'
import { createJobRunner } from './job-runner.server.ts'
import { createJobRunStore, type JobRunStore } from './job-runs.server.ts'
import type { JobRunRecord } from './job-run.ts'
import { type Job, isJobInBanner, stateOfJob } from './job.ts'
import type { ScheduledJob } from './scheduled-job.ts'

/* Every day at 7:00 in Prague, made up for until noon. */
const MORNING: ScheduledJob<'morning'> = {
  failedCallout: 'Úloha skončila s chybou.',
  failedEvent: 'Skončila s chybou',
  failingBanner: 'Ranní úloha teď neběží.',
  key: 'morning',
  name: 'Ranní úloha',
  resumesAfter: Temporal.Duration.from({ minutes: 15 }),
  schedule: { hour: 7, madeUpWithin: Temporal.Duration.from({ hours: 5 }), minute: 0 },
  summary: 'běží ráno',
}

let opened: OpenDatabase
let runs: JobRunStore

/** Whether an app that starts at that moment starts the job, whose runs are recorded so far. */
async function runsAt(moment: string): Promise<boolean> {
  let isStarted = false
  let runner = createJobRunner({
    jobs: [MORNING],
    now: () => Temporal.Instant.from(moment),
    reportError: (error) => {
      throw error
    },
    runs,
    work: {
      async morning() {
        isStarted = true
        return undefined
      },
    },
  })
  await runner.runDue()
  await runner.stop()
  return isStarted
}

/** A run the schedule started then; one that never ended is the one its process died in. */
async function ranAt(moment: string, { isFinished = true } = {}): Promise<void> {
  let at = Temporal.Instant.from(moment)
  await runs.start({ at, intervalMinutes: 1440, job: 'morning', runKey: moment })
  if (isFinished) await runs.finish('morning', moment, { at, error: null, outcome: 'ok' })
}

describe('a job made up for only within a limit', () => {
  beforeEach(async () => {
    opened = await jobsDatabase()
    runs = createJobRunStore(opened.database, { newId: newRowId })
  })

  afterEach(async () => {
    await opened.close()
  })

  it('makes up for a missed time up to the limit, once', async () => {
    await ranAt('2026-12-13T06:00:10Z')
    assert.equal(await runsAt('2026-12-14T05:59:59Z'), false)
    assert.equal(await runsAt('2026-12-14T11:00:00Z'), true)
    assert.equal(await runsAt('2026-12-14T11:00:00Z'), false)
  })

  it('leaves a time missed for longer to the next one, however many were missed', async () => {
    await ranAt('2026-12-10T06:00:10Z')
    assert.equal(await runsAt('2026-12-14T11:00:01Z'), false)
    assert.equal(await runsAt('2026-12-15T05:59:59Z'), false)
    assert.equal(await runsAt('2026-12-15T06:00:00Z'), true)
  })

  it('counts the limit in hours that passed on the days the clock changes', async () => {
    /* 7:00 is 5:00 UTC from 28 March on, and 6:00 UTC again from 31 October. */
    await ranAt('2027-03-27T06:00:10Z')
    assert.equal(await runsAt('2027-03-28T10:00:01Z'), false)
    assert.equal(await runsAt('2027-03-28T10:00:00Z'), true)
    await ranAt('2027-10-30T05:00:10Z')
    assert.equal(await runsAt('2027-10-31T05:59:59Z'), false)
    assert.equal(await runsAt('2027-10-31T11:00:00Z'), true)
  })

  it('takes an interrupted run up again only within the limit', async () => {
    await ranAt('2026-12-14T10:50:00Z', { isFinished: false })
    assert.equal(await runsAt('2026-12-14T11:05:00Z'), false)
    await ranAt('2026-12-15T06:00:10Z', { isFinished: false })
    assert.equal(await runsAt('2026-12-15T06:15:00Z'), false)
    assert.equal(await runsAt('2026-12-15T06:15:10Z'), true)
  })

  it('takes a run another starter recorded after the time for the day’s own', async () => {
    await ranAt('2026-12-14T06:34:00Z')
    assert.equal(await runsAt('2026-12-14T06:40:00Z'), false)
    assert.equal(await runsAt('2026-12-15T06:00:00Z'), true)
  })

  it('is Neběží as soon as the limit of the first missed time has passed', () => {
    let startedAt = Temporal.Instant.from('2026-12-13T06:00:10Z')
    let run: JobRunRecord = {
      error: null,
      finishedAt: startedAt.add({ seconds: 1 }),
      intervalMinutes: 1440,
      outcome: 'ok',
      startedAt,
      summary: null,
    }
    let kindAt = (job: Job, moment: string) =>
      stateOfJob(job, run, Temporal.Instant.from(moment)).kind
    assert.equal(kindAt(MORNING, '2026-12-14T11:05:00Z'), 'ok')
    assert.equal(kindAt(MORNING, '2026-12-14T11:05:01Z'), 'stopped')
    let isInBanner = isJobInBanner(MORNING, [run], Temporal.Instant.from('2026-12-14T11:05:01Z'))
    assert.equal(isInBanner, true)
  })
})
