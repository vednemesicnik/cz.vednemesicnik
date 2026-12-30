import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { stateOfJob } from '@vednemesicnik/server-kit/jobs/job.ts'
import { failedCalloutText } from '@vednemesicnik/server-kit/jobs/job-callout.ts'
import type { JobRunRecord } from '@vednemesicnik/server-kit/jobs/job-run.ts'
import { nextTime } from '@vednemesicnik/server-kit/jobs/job-schedule.ts'
import { describe, it } from 'remix/test'

import { type JobKey, JOBS } from './jobs.ts'
import { writeStandingOrdersRun } from './standing-orders-run.ts'

function jobOf(key: JobKey) {
  return JOBS.find((job) => job.key === key)!
}

describe('the background jobs', () => {
  it('run at their times on Prague’s clock', () => {
    let after = Temporal.Instant.from('2026-12-14T01:20:00Z')
    let times = Object.fromEntries(
      JOBS.map(({ key, schedule }) => [key, nextTime(schedule, after).toString()]),
    )

    assert.deepEqual(times, {
      accounting: '2026-12-14T02:00:00Z',
      bounces: '2026-12-14T01:30:00Z',
      'session-sweep': '2026-12-14T02:00:00Z',
      'standing-orders': '2026-12-14T02:00:00Z',
    })
  })

  it('take up only the standing orders after a run the process died in', () => {
    let resumed = JOBS.filter(({ resumesAfter }) => resumesAfter !== undefined)

    assert.deepEqual(
      resumed.map(({ key }) => key),
      ['standing-orders'],
    )
  })

  /* The job's sentence takes the place of the general one, which would say that invoices may be missing. */
  it('say which invoice has no document in place of what a failed run says in general', () => {
    let job = jobOf('standing-orders')
    let startedAt = Temporal.Instant.from('2026-12-14T02:00:00Z')
    let run: JobRunRecord = {
      error: 'x',
      finishedAt: startedAt,
      intervalMinutes: 60,
      outcome: 'failed',
      startedAt,
      summary: writeStandingOrdersRun({ unfiled: ['20260014'] }),
    }
    let generic = failedCalloutText(job, stateOfJob(job, run, startedAt), startedAt) ?? ''

    let text = job.failedCalloutOf?.(run, generic)?.text ?? ''

    assert.match(text, /20260014/)
    assert.ok(generic.startsWith(job.failedCallout))
    assert.ok(!text.includes(job.failedCallout))
  })
})
