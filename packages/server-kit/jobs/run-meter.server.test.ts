import * as assert from '../assert.ts'
import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it, type TestContext } from 'remix/test'

import { oneAtATime, type OpenDatabase } from '../database.server.ts'
import { jobsDatabase } from '../fixtures/jobs-database.ts'
import { newRowId } from '../row-id.server.ts'
import { createJobRunner } from './job-runner.server.ts'
import { createJobRunStore, type JobRunStore } from './job-runs.server.ts'
import {
  createRunMeter,
  excessOf,
  type Measurement,
  type Reading,
  type RunMeter,
} from './run-meter.server.ts'

const MARIE = { email: 'marie.horakova@vednemesicnik.test', name: 'Marie Horáková' }
const NOW = Temporal.Instant.from('2026-12-14T09:20:00Z')
const CALM: Reading = { delayMaximum: 2, delayMedian: 1, delayP99: 2, writeWait: 0 }

let opened: OpenDatabase
let runs: JobRunStore
let errors: Error[]

function meterWith(window: { longest: number; shortest: number }): RunMeter {
  return createRunMeter({
    database: opened.database,
    reportError: (error) => errors.push(error as Error),
    runs,
    window,
  })
}

const pause = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds))

/** Holds the whole process, as a long computation does. */
function block(milliseconds: number): void {
  let end = performance.now() + milliseconds
  while (performance.now() < end);
}

/** A write that keeps the queue for that long, and leaves the process free. */
const write = (milliseconds = 0) => oneAtATime(opened.database, () => pause(milliseconds))

function measurementIn(text: string | undefined): Measurement {
  return JSON.parse(text ?? 'null') as Measurement
}

const silenceErrors = (testContext: TestContext) =>
  testContext.mock.method(console, 'error', () => {})

describe('the meter of the runs of background jobs', () => {
  beforeEach(async () => {
    opened = await jobsDatabase()
    runs = createJobRunStore(opened.database, { newId: newRowId })
    errors = []
  })

  afterEach(async () => {
    await opened.close()
  })

  it('sees a run that holds the process from its first moment to its last', async (testContext) => {
    silenceErrors(testContext)
    let meter = meterWith({ longest: 60, shortest: 60 })
    let quiet = await meter.watchQuiet('digest', new AbortController().signal)
    let { measurement, report } = await meter.measure('digest', quiet, async () => {
      block(300)
      return 'done'
    })
    assert.equal(report, 'done')
    let { quiet: stored, run } = measurementIn(measurement)
    assert.deepEqual(stored, quiet)
    assert.ok(run.delayMaximum > 200, `the longest delay was ${run.delayMaximum} ms`)
    assert.ok(run.delayP99 > 200)
    assert.equal(errors.length, 1)
    assert.match(errors[0]?.message ?? '', /^digest held the event loop for [\d.]+ ms at p99/)
  })

  it('counts how long others waited to write, never the run itself', async (testContext) => {
    silenceErrors(testContext)
    let meter = meterWith({ longest: 1, shortest: 1 })
    let own = await meter.measure('digest', null, async () => {
      await Promise.all([write(150), write()])
    })
    assert.equal(measurementIn(own.measurement).run.writeWait, 0)
    assert.equal(errors.length, 0)

    let begin = () => {}
    let fromOutside = new Promise<void>((resolve) => {
      begin = resolve
    }).then(() => write())
    let held = await meter.measure('digest', null, async () => {
      let holding = write(250)
      begin()
      await holding
    })
    await fromOutside
    let { writeWait } = measurementIn(held.measurement).run
    assert.ok(writeWait > 200, `the other write waited ${writeWait} ms`)
    assert.match(errors[0]?.message ?? '', /^digest made another write wait [\d.]+ ms$/)
  })

  it('takes no window for quiet in which another job worked', async () => {
    let meter = meterWith({ longest: 40, shortest: 40 })
    let signal = new AbortController().signal
    let [startedWithin] = await Promise.all([
      meter.watchQuiet('digest', signal),
      pause(10).then(() => meter.measure('other', null, async () => undefined)),
    ])
    assert.equal(startedWithin, null)

    let working = meter.measure('other', null, () => pause(60))
    assert.equal(await meter.watchQuiet('digest', signal), null)
    await working
    assert.notEqual(await meter.watchQuiet('digest', signal), null)
  })

  it('watches for as long as the last run took, within its limits', async () => {
    let meter = meterWith({ longest: 400, shortest: 10 })
    /* A timer counts from the start of the event loop's turn, so it may end a little early. */
    let lengthOf = async () => {
      let from = performance.now()
      await meter.watchQuiet('digest', new AbortController().signal)
      return performance.now() - from
    }
    let lasted = async (at: Temporal.Instant, milliseconds: number) => {
      let runKey = at.toString()
      await runs.start({ at, intervalMinutes: 1440, job: 'digest', runKey })
      let end = at.add({ milliseconds })
      await runs.finish('digest', runKey, { at: end, error: null, outcome: 'ok' })
    }
    assert.ok((await lengthOf()) < 400)
    await lasted(NOW, 70)
    let asLong = await lengthOf()
    assert.ok(asLong > 50 && asLong < 400, `the window lasted ${asLong} ms`)
    await lasted(NOW.add({ hours: 1 }), 60_000)
    let longest = await lengthOf()
    assert.ok(longest > 350 && longest < 10_000, `the window lasted ${longest} ms`)
  })

  it('reports only what is over the limits, and no delay without a quiet window', () => {
    let run = { ...CALM, delayP99: 52, writeWait: 100 }
    assert.equal(excessOf({ quiet: CALM, run }), null)
    assert.equal(excessOf({ quiet: null, run: { ...run, delayP99: 900 } }), null)
    assert.equal(
      excessOf({ quiet: CALM, run: { ...run, delayP99: 52.1, writeWait: 100.1 } }),
      'held the event loop for 52.1 ms at p99, 2 ms in the quiet window and made another write wait 100.1 ms',
    )
  })

  it('lets the run go through when the window cannot be measured', async (testContext) => {
    silenceErrors(testContext)
    let meter = createRunMeter({
      database: opened.database,
      reportError: (error) => errors.push(error as Error),
      runs: { latest: () => Promise.reject(new Error('disk I/O error')) },
    })
    assert.equal(await meter.watchQuiet('digest', new AbortController().signal), null)
    assert.equal(errors[0]?.message, 'disk I/O error')
  })
})

describe('the runner with a meter', () => {
  beforeEach(async () => {
    opened = await jobsDatabase()
    runs = createJobRunStore(opened.database, { newId: newRowId })
    errors = []
  })

  afterEach(async () => {
    await opened.close()
  })

  let worked = 0
  let runnerWith = (meter: RunMeter) => {
    worked = 0
    return createJobRunner({
      jobs: [
        {
          failedCallout: 'Úloha skončila s chybou.',
          failedEvent: 'Skončila s chybou',
          failingBanner: 'Úloha teď neběží.',
          key: 'digest',
          name: 'Úloha',
          schedule: { hour: 7, minute: 0 },
          summary: 'dělá svou práci',
        },
      ],
      meter,
      now: () => NOW,
      reportError: (error) => errors.push(error as Error),
      runs,
      work: {
        async digest() {
          worked += 1
          return undefined
        },
      },
    })
  }

  it('keeps what a run cost beside the window before it', async () => {
    await runnerWith(meterWith({ longest: 40, shortest: 40 })).runScheduled('digest')
    let rows = (await opened.database.exec(sql`SELECT outcome, measurement FROM job_runs`)).rows
    assert.equal(rows?.length, 1)
    assert.equal(rows?.[0]?.['outcome'], 'ok')
    let measurement = measurementIn(String(rows?.[0]?.['measurement']))
    let figures = ['delayMaximum', 'delayMedian', 'delayP99', 'writeWait']
    assert.deepEqual(Object.keys(measurement.run).sort(), figures)
    assert.deepEqual(Object.keys(measurement.quiet ?? {}).sort(), figures)
  })

  it('opens no run when the app stops in the window, and asks nobody to wait for it', async () => {
    let runner = runnerWith(meterWith({ longest: 60_000, shortest: 60_000 }))
    await runner.runNow('digest', MARIE)
    let since = NOW.subtract({ minutes: 1 })
    assert.notEqual(await runs.pendingStart('digest', since), null)
    let from = performance.now()
    await runner.stop()
    assert.ok(performance.now() - from < 1000)
    assert.equal(worked, 0)
    assert.equal(await runs.latest('digest'), null)
    assert.equal(await runs.pendingStart('digest', since), null)
    assert.deepEqual(errors, [])
  })
})
