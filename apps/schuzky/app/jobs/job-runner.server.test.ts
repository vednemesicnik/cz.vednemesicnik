import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { migrateDatabase, type OpenDatabase, openDatabase } from '../data/database.server.ts'
import { createJobRunStore, type JobRunStore } from '../data/job-runs.server.ts'
import { createJobRunner, type JobRunner } from './job-runner.server.ts'
import type { JobReport } from './job-work.server.ts'
import { type JobKey, JOBS } from './jobs.ts'

const MARIE = { email: 'marie.horakova@vednemesicnik.test', name: 'Marie Horáková' }

/* 10:20 on 14 December in Prague. */
const START = Temporal.Instant.from('2026-12-14T09:20:00Z')

/* An hourly job, a nightly one and the one that is taken up again. */
const KEYS: readonly JobKey[] = ['limit-sweep', 'reminders', 'session-sweep']

let opened: OpenDatabase
let runs: JobRunStore
let clock: Temporal.Instant
let worked: JobKey[]
let errors: unknown[]
/** Runs opened and not yet through, the deleting of old runs included. */
let open: number
let work: (job: JobKey, at: Temporal.Instant) => Promise<JobReport | undefined>

function runnerNow(): JobRunner {
  let store = runs
  let recorded = (job: JobKey) => (at: Temporal.Instant) => {
    worked.push(job)
    return work(job, at)
  }
  return createJobRunner({
    jobs: JOBS.filter(({ key }) => KEYS.includes(key)),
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
      closing: recorded('closing'),
      'event-check': recorded('event-check'),
      'limit-sweep': recorded('limit-sweep'),
      reminders: recorded('reminders'),
      retention: recorded('retention'),
      'session-sweep': recorded('session-sweep'),
    },
  })
}

/** Looks at the clock at that moment, as the app does every minute, and lets the jobs finish. */
async function tickAt(runner: JobRunner, at: string): Promise<readonly JobKey[]> {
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
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    runs = createJobRunStore(opened.database)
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
    await runner.runNow('limit-sweep', MARIE)
    await runner.stop()
    assert.equal(errors.length, 1)
    isBroken = false
    let next = runnerNow()
    await next.runNow('limit-sweep', MARIE)
    await next.stop()
    assert.deepEqual(worked, ['limit-sweep'])
  })

  it('waits for the first time of a job that never ran, then runs it once', async () => {
    let runner = runnerNow()
    assert.deepEqual(await tickAt(runner, '2026-12-14T09:59:59Z'), [])
    assert.deepEqual(await tickAt(runner, '2026-12-14T10:00:10Z'), ['limit-sweep'])
    assert.deepEqual(await tickAt(runner, '2026-12-14T10:01:10Z'), [])
    /* 3:00 in Prague. */
    assert.deepEqual(await tickAt(runner, '2026-12-15T02:00:10Z'), ['session-sweep', 'limit-sweep'])
    assert.deepEqual(await tickAt(runner, '2026-12-15T02:01:10Z'), [])
  })

  it('makes up once for the times missed while the process was down', async () => {
    let before = runnerNow()
    await tickAt(before, '2026-12-15T02:00:10Z')
    await before.stop()

    clock = Temporal.Instant.from('2026-12-18T07:30:00Z')
    let after = runnerNow()
    assert.deepEqual(await tickAt(after, '2026-12-18T07:30:00Z'), ['session-sweep', 'limit-sweep'])
    assert.deepEqual(await tickAt(after, '2026-12-18T07:31:00Z'), [])
  })

  it('takes up the reminders of a process that died, and no other job', async () => {
    let at = Temporal.Instant.from('2026-12-15T07:00:10Z')
    let died = { at, intervalMinutes: 1440, startKey: undefined }
    await runs.start({ ...died, job: 'reminders', runKey: 'reminders-died' })
    await runs.start({ ...died, job: 'session-sweep', runKey: 'session-sweep-died' })
    let runner = runnerNow()
    assert.deepEqual(await tickAt(runner, '2026-12-15T07:15:00Z'), ['limit-sweep'])
    assert.deepEqual(await tickAt(runner, '2026-12-15T07:15:10Z'), ['reminders'])
    assert.deepEqual(await tickAt(runner, '2026-12-15T07:31:00Z'), [])
  })

  it('records how a run ended, and a throw as a failure that is reported', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let runner = runnerNow()
    await runner.runScheduled('session-sweep')
    let good = await runs.latest('session-sweep')
    assert.equal(good?.outcome, 'ok')
    assert.equal(good?.intervalMinutes, 1440)
    assert.equal(good?.startedBy, null)

    work = async () => {
      throw new Error('disk I/O error')
    }
    clock = clock.add({ minutes: 1 })
    await runner.runScheduled('session-sweep')
    let failed = await runs.latest('session-sweep')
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
    await runner.runNow('limit-sweep', MARIE)
    await tickAt(runner, '2026-12-14T09:59:00Z')
    assert.deepEqual((await runs.latest('limit-sweep'))?.startedBy, MARIE)
    assert.equal(await runs.latestScheduled('limit-sweep'), null)
    assert.deepEqual(await tickAt(runner, '2026-12-14T10:00:10Z'), ['limit-sweep'])
  })

  it('never runs a job twice at once, and waits for it before it stops', async () => {
    let finish = () => {}
    work = () =>
      new Promise<undefined>((resolve) => {
        finish = () => resolve(undefined)
      })
    let runner = runnerNow()
    await runner.runNow('limit-sweep', MARIE)
    while (worked.length === 0) await new Promise((resolve) => setTimeout(resolve, 1))
    await runner.runNow('limit-sweep', MARIE)
    clock = Temporal.Instant.from('2026-12-14T10:00:10Z')
    await runner.runDue()
    assert.deepEqual(worked, ['limit-sweep'])

    let isStopped = false
    let stopping = runner.stop().then(() => {
      isStopped = true
    })
    await new Promise((resolve) => setTimeout(resolve, 5))
    assert.equal(isStopped, false)
    finish()
    await stopping
    assert.equal((await runs.latest('limit-sweep'))?.outcome, 'ok')

    await runner.runNow('session-sweep', MARIE)
    await runner.runDue()
    assert.deepEqual(worked, ['limit-sweep'])
  })

  it('forgets the runs older than the history shows', async () => {
    let runner = runnerNow()
    await runner.runNow('session-sweep', MARIE)
    await runner.runScheduled('limit-sweep')
    await tickAt(runner, '2026-12-14T09:30:00Z')
    clock = START.add({ hours: 24 * 31 })
    await runner.runScheduled('session-sweep')
    let kept = await runs.history('session-sweep', START.subtract({ hours: 1 }))
    assert.deepEqual(
      kept.map((run) => run.startedBy),
      [null],
    )
  })
})
