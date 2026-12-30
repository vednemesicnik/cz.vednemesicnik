import { randomUUID } from 'node:crypto'

import { RequestContext } from 'remix/router'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import type { OpenDatabase } from '../database.server.ts'
import { jobsDatabase } from '../fixtures/jobs-database.ts'
import { FailingJobs, loadFailingJobs } from './failing-jobs.server.ts'
import type { Job } from './job.ts'
import { createJobRunStore, type JobRunStore } from './job-runs.server.ts'

const NOW = Temporal.Instant.from('2026-12-14T09:20:00Z')

function jobOf(key: string): Job {
  return {
    failedCallout: 'Úloha skončila s chybou.',
    failedEvent: 'Skončila s chybou',
    failingBanner: 'Úloha teď neběží.',
    key,
    name: 'Úloha',
    schedule: { minute: 0 },
    summary: 'dělá svou práci',
  }
}

const JOBS = [jobOf('sheet'), jobOf('sweep')]

let opened: OpenDatabase
let runs: JobRunStore

/** The keys of the jobs the banner of a request would name, for somebody told of `watched`. */
async function failingFor(watched: readonly Job[]): Promise<string[]> {
  let context = new RequestContext(new Request('http://localhost/'))
  await loadFailingJobs(runs, { now: () => NOW, watchedBy: () => watched })(
    context,
    async () => new Response(),
  )
  return context.get(FailingJobs).map(({ key }) => key)
}

describe('the failing jobs of a request', () => {
  beforeEach(async () => {
    opened = await jobsDatabase()
    runs = createJobRunStore(opened.database, { newId: randomUUID })
    for (let { key } of JOBS) {
      for (let hoursAgo of [2, 1]) {
        let at = NOW.subtract({ hours: hoursAgo })
        let runKey = `${key}-${hoursAgo}`
        await runs.start({ at, intervalMinutes: 60, job: key, runKey })
        await runs.finish(key, runKey, { at, error: 'timeout', outcome: 'failed' })
      }
    }
  })

  afterEach(() => opened.close())

  it('are those the person who asks is told of', async () => {
    assert.deepEqual(await failingFor(JOBS), ['sheet', 'sweep'])
    assert.deepEqual(await failingFor(JOBS.slice(1)), ['sweep'])
  })

  it('are none for somebody told of no job', async () => {
    assert.deepEqual(await failingFor([]), [])
  })
})
