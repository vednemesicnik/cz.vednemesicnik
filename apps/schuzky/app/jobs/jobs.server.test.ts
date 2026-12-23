import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createJobRunner } from '@vednemesicnik/server-kit/jobs/job-runner.server.ts'
import { describe, it } from 'remix/test'

import { migrateDatabase, openDatabase } from '../data/database.server.ts'
import { createJobRunStore } from '../data/job-runs.server.ts'
import type { JobWork } from './job-work.server.ts'
import { type JobKey, JOBS } from './jobs.ts'

/** Which jobs a look at the clock starts at each of these moments, by the runs recorded so far. */
async function startedAt(
  moments: readonly string[],
  died: { at: string; jobs: readonly JobKey[] } | null = null,
): Promise<JobKey[][]> {
  let opened = openDatabase(':memory:')
  try {
    await migrateDatabase(opened.database)
    let runs = createJobRunStore(opened.database)
    for (let job of died?.jobs ?? []) {
      let at = Temporal.Instant.from(died?.at ?? '')
      await runs.start({ at, intervalMinutes: 1440, job, runKey: `${job}-died` })
    }
    let clock = Temporal.Instant.from(moments[0] ?? '')
    let started: JobKey[][] = []
    let createRunner = () => {
      let work = Object.fromEntries(
        JOBS.map(({ key }) => [
          key,
          async () => {
            started.at(-1)?.push(key)
            return undefined
          },
        ]),
      ) as unknown as JobWork
      let reportError = (error: unknown) => {
        throw error
      }
      return createJobRunner({ jobs: JOBS, now: () => clock, reportError, runs, work })
    }
    for (let moment of moments) {
      /* A runner of its own at every moment, as after a restart; one that stops waits for its runs. */
      let runner = createRunner()
      clock = Temporal.Instant.from(moment)
      started.push([])
      await runner.runDue()
      await runner.stop()
    }
    return started
  } finally {
    await opened.close()
  }
}

describe('the times of the background jobs', () => {
  it('starts each job at its own time in Prague, once', async () => {
    let all: JobKey[] = ['event-check', 'closing', 'session-sweep', 'retention', 'reminders']
    let before = { at: '2026-12-13T07:00:10Z', jobs: all }
    let [, two, halfPastTwo, three, tenPastThree, eight, again] = await startedAt(
      [
        '2026-12-14T00:59:00Z',
        '2026-12-14T01:00:10Z',
        '2026-12-14T01:30:10Z',
        '2026-12-14T02:00:10Z',
        '2026-12-14T02:10:10Z',
        '2026-12-14T07:00:10Z',
        '2026-12-14T07:01:10Z',
      ],
      before,
    )
    let withoutHourly = (keys: readonly JobKey[] = []) =>
      keys.filter((key) => key !== 'limit-sweep')
    assert.deepEqual(withoutHourly(two), ['event-check'])
    assert.deepEqual(withoutHourly(halfPastTwo), ['closing'])
    assert.deepEqual(withoutHourly(three), ['session-sweep'])
    assert.deepEqual(withoutHourly(tenPastThree), ['retention'])
    assert.deepEqual(withoutHourly(eight), ['reminders'])
    assert.deepEqual(withoutHourly(again), [])
  })

  it('makes up for a missed time however late, and takes up only the reminders again', async () => {
    let night: JobKey[] = ['event-check', 'closing', 'session-sweep', 'retention']
    let [evening] = await startedAt(['2026-12-14T21:05:00Z'], {
      at: '2026-12-13T02:10:10Z',
      jobs: night,
    })
    assert.deepEqual(evening, night)

    let [soon, later] = await startedAt(['2026-12-14T07:15:00Z', '2026-12-14T07:15:10Z'], {
      at: '2026-12-14T07:00:10Z',
      jobs: [...night, 'reminders'],
    })
    assert.deepEqual(soon, [])
    assert.deepEqual(later, ['reminders'])
  })
})
