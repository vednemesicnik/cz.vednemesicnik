import * as assert from '../assert.ts'
import { describe, it } from 'remix/test'

import {
  isFailingRepeatedly,
  isInJobsBanner,
  jobHealth,
  jobState,
  type JobRunRecord,
} from './job-run.ts'
import type { ExactTimes } from './job-schedule.ts'

/** Two minutes past every hour and every half. */
const TIMES: ExactTimes = { every: 30, offset: 2, unit: 'minute' }
const START = Temporal.Instant.from('2026-11-19T08:02:00Z')
const RUN = { intervalMinutes: 30, startedAt: START }

describe('jobHealth', () => {
  it('knows nothing before the first run', () => {
    assert.deepEqual(jobHealth(null, START, TIMES), { kind: 'never' })
  })

  it('names the next run by its time', () => {
    assert.deepEqual(jobHealth(RUN, START.add({ minutes: 10 }), TIMES), {
      kind: 'running',
      lastStartedAt: START,
      next: Temporal.Instant.from('2026-11-19T08:32:00Z'),
    })
  })

  it('promises no run once its time has passed', () => {
    let health = jobHealth(RUN, START.add({ minutes: 40 }), TIMES)
    assert.equal(health.kind === 'running' ? health.next : 'other', null)
  })

  it('calls a job that missed two runs stopped', () => {
    assert.equal(jobHealth(RUN, START.add({ minutes: 64 }), TIMES).kind, 'running')
    assert.deepEqual(jobHealth(RUN, START.add({ minutes: 66 }), TIMES), {
      kind: 'stopped',
      lastStartedAt: START,
    })
  })
})

describe('jobState', () => {
  const OPEN = { ...RUN, error: null, finishedAt: null, outcome: null, summary: null }
  const OK = {
    ...RUN,
    error: null,
    finishedAt: START.add({ minutes: 2 }),
    outcome: 'ok' as const,
    summary: null,
  }
  const FAILED = { ...OK, error: 'Reply check failed: timeout', outcome: 'failed' as const }

  it('knows nothing before the first run', () => {
    assert.deepEqual(jobState(null, START, TIMES), { kind: 'never' })
  })

  it('calls an open run running until it has been open past the time a run lasts', () => {
    assert.deepEqual(jobState(OPEN, START.add({ minutes: 10 }), TIMES), {
      kind: 'running',
      startedAt: START,
    })
    assert.deepEqual(jobState(OPEN, START.add({ minutes: 11 }), TIMES), {
      isUnreported: true,
      kind: 'failed',
      lastStartedAt: START,
      next: Temporal.Instant.from('2026-11-19T08:32:00Z'),
    })
  })

  it('takes the outcome of a finished run, with the next run while it is ahead', () => {
    assert.deepEqual(jobState(OK, START.add({ minutes: 10 }), TIMES), {
      kind: 'ok',
      lastStartedAt: START,
      next: Temporal.Instant.from('2026-11-19T08:32:00Z'),
    })
    assert.deepEqual(jobState(FAILED, START.add({ minutes: 40 }), TIMES), {
      isUnreported: false,
      kind: 'failed',
      lastStartedAt: START,
      next: null,
    })
  })

  it('calls a job that missed two runs stopped, whatever its last run did', () => {
    for (let run of [OPEN, OK, FAILED]) {
      assert.deepEqual(jobState(run, START.add({ minutes: 66 }), TIMES), {
        kind: 'stopped',
        lastStartedAt: START,
      })
    }
  })
})

const NOW = START.add({ hours: 3 })

/** A run that started `minutesAgo` before `NOW`, and how it ended, if it did. */
function run(minutesAgo: number, outcome?: 'failed' | 'ok'): JobRunRecord {
  let startedAt = NOW.subtract({ minutes: minutesAgo })
  if (outcome === undefined) {
    return {
      error: null,
      finishedAt: null,
      intervalMinutes: 30,
      outcome: null,
      startedAt,
      summary: null,
    }
  }
  return {
    error: outcome === 'failed' ? 'Reply check failed: timeout' : null,
    finishedAt: startedAt.add({ minutes: 1 }),
    intervalMinutes: 30,
    outcome,
    startedAt,
    summary: null,
  }
}

describe('isFailingRepeatedly', () => {
  it('needs two runs that ended, so none or one failure is not enough', () => {
    assert.equal(isFailingRepeatedly([], NOW), false)
    assert.equal(isFailingRepeatedly([run(5, 'failed')], NOW), false)
    assert.equal(isFailingRepeatedly([run(5, 'failed'), run(35, 'ok')], NOW), false)
  })

  it('shows after two failures in a row, and a success after them ends it', () => {
    assert.equal(isFailingRepeatedly([run(5, 'failed'), run(35, 'failed')], NOW), true)
    assert.equal(
      isFailingRepeatedly([run(5, 'ok'), run(35, 'failed'), run(65, 'failed')], NOW),
      false,
    )
    assert.equal(
      isFailingRepeatedly([run(5, 'failed'), run(35, 'ok'), run(65, 'failed')], NOW),
      false,
    )
  })

  it('counts a run open past its time as failed', () => {
    assert.equal(isFailingRepeatedly([run(11), run(35, 'failed')], NOW), true)
    assert.equal(isFailingRepeatedly([run(11), run(41)], NOW), true)
  })

  it('skips a run still within its time, so the banner holds while it runs', () => {
    assert.equal(isFailingRepeatedly([run(2), run(32, 'failed'), run(62, 'failed')], NOW), true)
    assert.equal(isFailingRepeatedly([run(2), run(32, 'failed')], NOW), false)
  })
})

describe('isInJobsBanner', () => {
  it('leaves out a job that never reported and one that runs', () => {
    assert.equal(isInJobsBanner([], NOW, { schedule: TIMES }), false)
    assert.equal(isInJobsBanner([run(10, 'ok')], NOW, { schedule: TIMES }), false)
    assert.equal(isInJobsBanner([run(5, 'failed'), run(35, 'ok')], NOW, { schedule: TIMES }), false)
  })

  it('takes a job that missed two runs, whatever its last run did', () => {
    assert.equal(isInJobsBanner([run(70, 'ok')], NOW, { schedule: TIMES }), true)
    assert.equal(
      isInJobsBanner([run(70, 'failed'), run(100, 'ok')], NOW, { schedule: TIMES }),
      true,
    )
  })

  it('takes a job that failed twice in a row, and keeps it once it goes quiet', () => {
    assert.equal(
      isInJobsBanner([run(5, 'failed'), run(35, 'failed')], NOW, { schedule: TIMES }),
      true,
    )
    assert.equal(
      isInJobsBanner([run(70, 'failed'), run(100, 'failed')], NOW, { schedule: TIMES }),
      true,
    )
  })
})

describe('a start by hand', () => {
  const MARIE = { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' }

  it('makes the job Běží from the moment it was asked for, until its run reports', () => {
    let asked = NOW.subtract({ minutes: 1 })
    assert.deepEqual(jobState(run(20, 'ok'), NOW, TIMES, { pendingStartAt: asked }), {
      kind: 'running',
      startedAt: asked,
    })
    assert.deepEqual(jobState(null, NOW, TIMES, { pendingStartAt: asked }), {
      kind: 'running',
      startedAt: asked,
    })
  })

  it('takes its outcome from the run by hand, and Neběží from the schedule alone', () => {
    let byHand = { ...run(5, 'ok'), startedBy: MARIE }
    let scheduled = run(90, 'ok')
    /* Neběží by the schedule, with the time of its last run, not the run by hand. */
    assert.deepEqual(jobState(byHand, NOW, TIMES, { scheduled }), {
      kind: 'stopped',
      lastStartedAt: scheduled.startedAt,
    })
    let recent = run(20, 'failed')
    assert.deepEqual(
      jobState({ ...run(5, 'failed'), startedBy: MARIE }, NOW, TIMES, { scheduled: recent }),
      {
        isUnreported: false,
        kind: 'failed',
        lastStartedAt: NOW.subtract({ minutes: 5 }),
        /* The next run is the schedule's, from its last run 20 minutes ago. */
        next: Temporal.Instant.from('2026-11-19T11:02:00Z'),
      },
    )
  })

  it('leaves a job only ever started by hand without a next run, and never Neběží', () => {
    let byHand = { ...run(120, 'ok'), startedBy: MARIE }
    assert.deepEqual(jobState(byHand, NOW, TIMES, { scheduled: null }), {
      kind: 'ok',
      lastStartedAt: byHand.startedAt,
      next: null,
    })
  })

  it('keeps a job whose schedule went quiet in the banner after a good run by hand', () => {
    let runs = [{ ...run(5, 'ok'), startedBy: MARIE }, run(90, 'ok')]
    assert.equal(isInJobsBanner(runs, NOW, { schedule: TIMES }), true)
    assert.equal(isInJobsBanner(runs, NOW, { schedule: TIMES, scheduled: run(10, 'ok') }), false)
  })
})
