import * as assert from '../assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import type { OpenDatabase } from '../database.server.ts'
import { jobsDatabase } from '../fixtures/jobs-database.ts'
import { newRowId } from '../row-id.server.ts'
import { createJobRunner, type JobRunner } from './job-runner.server.ts'
import { createJobRunStore, type JobRunStore } from './job-runs.server.ts'
import type { JobReport, ScheduledJob } from './scheduled-job.ts'

const MARIE = { email: 'marie.horakova@vednemesicnik.test', name: 'Marie Horáková' }

/* 10:20 on 14 December in Prague. */
const START = Temporal.Instant.from('2026-12-14T09:20:00Z')

type JobKey = 'hourly' | 'nightly' | 'reminders'

const WORDS = {
  failedCallout: 'Úloha skončila s chybou.',
  failedEvent: 'Skončila s chybou',
  failingBanner: 'Úloha teď neběží.',
  name: 'Úloha',
  summary: 'dělá svou práci',
}

const JOBS: readonly ScheduledJob<JobKey>[] = [
  {
    ...WORDS,
    key: 'reminders',
    resumesAfter: Temporal.Duration.from({ minutes: 15 }),
    schedule: { hour: 8, minute: 0 },
  },
  { ...WORDS, key: 'nightly', schedule: { hour: 3, minute: 0 } },
  { ...WORDS, key: 'hourly', schedule: { minute: 0 } },
]

let opened: OpenDatabase
let runs: JobRunStore
let clock: Temporal.Instant
let worked: JobKey[]
let errors: unknown[]
/** Runs opened and not yet through, the deleting of old runs included. */
let open: number
let work: (job: JobKey, at: Temporal.Instant) => Promise<JobReport | undefined>

function runnerNow(): JobRunner<JobKey> {
  let store = runs
  let recorded = (job: JobKey) => (at: Temporal.Instant) => {
    worked.push(job)
    return work(job, at)
  }
  return createJobRunner({
    jobs: JOBS,
    now: () => clock,
    reportError: (error) => errors.push(error),
    runs: {
      ...store,
      async prune(...query) {
        await store.prune(...query)
        open -= 1
      },
      async start(run) {
        open += 1
        let isOpened = false
        try {
          isOpened = await store.start(run)
        } finally {
          if (!isOpened) open -= 1
        }
        return isOpened
      },
    },
    work: {
      hourly: recorded('hourly'),
      nightly: recorded('nightly'),
      reminders: recorded('reminders'),
    },
  })
}

/** Looks at the clock at that moment, as the app does every minute, and lets the jobs finish. */
async function tickAt(runner: JobRunner<JobKey>, at: string): Promise<readonly JobKey[]> {
  clock = Temporal.Instant.from(at)
  worked = []
  await runner.runDue()
  /* At least one turn of the loop, in which the runner takes a run that is through off its list. */
  do await new Promise((resolve) => setTimeout(resolve, 1))
  while (open > 0)
  return worked
}

describe('the runner of the background jobs', () => {
  beforeEach(async () => {
    opened = await jobsDatabase()
    runs = createJobRunStore(opened.database, { newId: newRowId })
    clock = START
    worked = []
    errors = []
    open = 0
    work = async () => undefined
  })

  afterEach(async () => {
    await opened.close()
  })

  it('lets a job be started again when its start could not open a run', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let store = runs
    let isBroken = true
    runs = {
      ...store,
      start: (run) => (isBroken ? Promise.reject(new Error('disk full')) : store.start(run)),
    }
    let runner = runnerNow()
    await runner.runNow('hourly', MARIE)
    await runner.stop()
    assert.equal(errors.length, 1)
    isBroken = false
    let next = runnerNow()
    await next.runNow('hourly', MARIE)
    await next.stop()
    assert.deepEqual(worked, ['hourly'])
  })

  it('waits for the first time of a job that never ran, then runs it once', async () => {
    let runner = runnerNow()
    assert.deepEqual(await tickAt(runner, '2026-12-14T09:59:59Z'), [])
    assert.deepEqual(await tickAt(runner, '2026-12-14T10:00:10Z'), ['hourly'])
    assert.deepEqual(await tickAt(runner, '2026-12-14T10:01:10Z'), [])
    /* 3:00 in Prague. */
    assert.deepEqual(await tickAt(runner, '2026-12-15T02:00:10Z'), ['nightly', 'hourly'])
    assert.deepEqual(await tickAt(runner, '2026-12-15T02:01:10Z'), [])
  })

  it('runs a job every few hours at each of its times, and records how far apart they are', async () => {
    let runner = createJobRunner({
      jobs: [{ ...WORDS, key: 'hourly', schedule: { every: 3, unit: 'hour' } }],
      now: () => clock,
      reportError: (error) => errors.push(error),
      runs,
      work: {
        hourly: async () => {
          worked.push('hourly')
          return undefined
        },
      },
    })
    /* 11:59, 12:00, 12:01 and 15:00 in Prague. */
    for (let time of ['10:59:10', '11:00:10', '11:01:10', '14:00:10']) {
      clock = Temporal.Instant.from(`2026-12-14T${time}Z`)
      await runner.runDue()
      while ((await runs.latest('hourly'))?.outcome === null) {
        await new Promise((resolve) => setTimeout(resolve, 1))
      }
    }
    await runner.stop()
    assert.deepEqual(worked, ['hourly', 'hourly'])
    assert.equal((await runs.latest('hourly'))?.intervalMinutes, 180)
    assert.deepEqual(errors, [])
  })

  it('makes up once for the times missed while the process was down', async () => {
    let before = runnerNow()
    await tickAt(before, '2026-12-15T02:00:10Z')
    await before.stop()

    clock = Temporal.Instant.from('2026-12-18T07:30:00Z')
    let after = runnerNow()
    assert.deepEqual(await tickAt(after, '2026-12-18T07:30:00Z'), ['nightly', 'hourly'])
    assert.deepEqual(await tickAt(after, '2026-12-18T07:31:00Z'), [])
  })

  it('takes up the reminders of a process that died, and no other job', async () => {
    let at = Temporal.Instant.from('2026-12-15T07:00:10Z')
    let died = { at, intervalMinutes: 1440, startKey: undefined }
    await runs.start({ ...died, job: 'reminders', runKey: 'reminders-died' })
    await runs.start({ ...died, job: 'nightly', runKey: 'nightly-died' })
    let runner = runnerNow()
    assert.deepEqual(await tickAt(runner, '2026-12-15T07:15:00Z'), ['hourly'])
    assert.deepEqual(await tickAt(runner, '2026-12-15T07:15:10Z'), ['reminders'])
    assert.deepEqual(await tickAt(runner, '2026-12-15T07:31:00Z'), [])
  })

  it('records how a run ended, and a throw as a failure that is reported', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let runner = runnerNow()
    await runner.runScheduled('nightly')
    let good = await runs.latest('nightly')
    assert.equal(good?.outcome, 'ok')
    assert.equal(good?.intervalMinutes, 1440)
    assert.equal(good?.startedBy, null)

    work = async () => {
      throw new Error('disk I/O error')
    }
    clock = clock.add({ minutes: 1 })
    await runner.runScheduled('nightly')
    let failed = await runs.latest('nightly')
    assert.equal(failed?.outcome, 'failed')
    assert.equal(failed?.error, 'disk I/O error')
    assert.equal(errors.length, 1)
  })

  it('records what a run says of itself, and that it failed without throwing', async () => {
    let runner = runnerNow()
    work = async () => ({ error: 'E-mails not confirmed: 2', summary: '{"unconfirmed":2}' })
    await runner.runScheduled('reminders')
    let run = await runs.latest('reminders')
    assert.equal(run?.outcome, 'failed')
    assert.equal(run?.error, 'E-mails not confirmed: 2')
    assert.equal(run?.summary, '{"unconfirmed":2}')
    assert.deepEqual(errors, [])
  })

  it('lets a job work as if it were another moment, and records the run at the present', async () => {
    let workedAt: Temporal.Instant | null = null
    work = async (_job, at) => {
      workedAt = at
      return undefined
    }
    let later = START.add({ hours: 48 })
    await runnerNow().runScheduled('reminders', later)
    assert.deepEqual(workedAt, later)
    assert.deepEqual((await runs.latest('reminders'))?.startedAt, START)
  })

  it('names who started a run by hand, and still runs the job at its time', async () => {
    let runner = runnerNow()
    await runner.runNow('hourly', MARIE)
    await tickAt(runner, '2026-12-14T09:59:00Z')
    assert.deepEqual((await runs.latest('hourly'))?.startedBy, MARIE)
    assert.equal(await runs.latestScheduled('hourly'), null)
    assert.deepEqual(await tickAt(runner, '2026-12-14T10:00:10Z'), ['hourly'])
  })

  it('never runs a job twice at once, and waits for it before it stops', async () => {
    let finish = () => {}
    work = () =>
      new Promise<undefined>((resolve) => {
        finish = () => resolve(undefined)
      })
    let runner = runnerNow()
    await runner.runNow('hourly', MARIE)
    while (worked.length === 0) await new Promise((resolve) => setTimeout(resolve, 1))
    await runner.runNow('hourly', MARIE)
    clock = Temporal.Instant.from('2026-12-14T10:00:10Z')
    await runner.runDue()
    assert.deepEqual(worked, ['hourly'])

    let isStopped = false
    let stopping = runner.stop().then(() => {
      isStopped = true
    })
    await new Promise((resolve) => setTimeout(resolve, 5))
    assert.equal(isStopped, false)
    finish()
    await stopping
    assert.equal((await runs.latest('hourly'))?.outcome, 'ok')

    await runner.runNow('nightly', MARIE)
    await runner.runDue()
    assert.deepEqual(worked, ['hourly'])
  })

  it('forgets the runs older than the history shows', async () => {
    let runner = runnerNow()
    await runner.runNow('nightly', MARIE)
    await runner.runScheduled('hourly')
    await tickAt(runner, '2026-12-14T09:30:00Z')
    clock = START.add({ hours: 24 * 31 })
    await runner.runScheduled('nightly')
    let kept = await runs.history('nightly', START.subtract({ hours: 1 }))
    assert.deepEqual(
      kept.map((run) => run.startedBy),
      [null],
    )
  })
})
