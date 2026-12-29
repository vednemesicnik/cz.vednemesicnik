import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { failingWork } from './failing-work.ts'
import { createFakeJobControls } from './fake-job-controls.server.ts'
import type { JobWork, ScheduledJob } from './scheduled-job.ts'

type Key = 'letters' | 'sweep'

function job(key: Key): ScheduledJob<Key> {
  return {
    failedCallout: '',
    failedEvent: '',
    failingBanner: '',
    key,
    name: `Job ${key}`,
    schedule: { minute: 0 },
    summary: '',
  }
}

function sent(fields: Record<string, string>): Request {
  return new Request('http://127.0.0.1/', { body: new URLSearchParams(fields), method: 'POST' })
}

describe("the fake's panel of background jobs", () => {
  it('runs a job, on a later day when asked', async () => {
    let controls = createFakeJobControls('/_fake', [job('letters'), job('sweep')])
    let runs: { days: number; key: Key }[] = []
    let run = async (key: Key, workAt: Temporal.Instant) => {
      let hours = workAt.since(Temporal.Now.instant()).total('hours')
      runs.push({ days: Math.round(Math.abs(hours) / 24), key })
    }

    assert.ok(await controls.change('/_fake/jobs/run', sent({ job: 'sweep' }), run))
    assert.ok(await controls.change('/_fake/jobs/run', sent({ days: '31', job: 'letters' }), run))

    assert.deepEqual(runs, [
      { days: 0, key: 'sweep' },
      { days: 31, key: 'letters' },
    ])
  })

  it('makes a job fail until it is told to let it succeed', async () => {
    let controls = createFakeJobControls('/_fake', [job('letters'), job('sweep')])
    let work: JobWork<Key> = failingWork(
      { letters: async () => undefined, sweep: async () => undefined },
      controls.fails,
    )
    let at = Temporal.Now.instant()
    let toggle = () =>
      controls.change('/_fake/jobs/fail', sent({ job: 'sweep' }), () => Promise.reject())

    assert.ok(await toggle())
    await assert.rejects(work.sweep(at), /on purpose/)
    assert.equal(await work.letters(at), undefined)
    assert.match(String(controls.section('')), /\(fails\)/)

    assert.ok(await toggle())
    assert.equal(await work.sweep(at), undefined)
  })

  it('knows no other job and no other path', async () => {
    let controls = createFakeJobControls('/_fake', [job('sweep')])
    let run = () => Promise.reject(new Error('nothing was to run'))

    assert.equal(await controls.change('/_fake/jobs/run', sent({ job: 'letters' }), run), false)
    assert.equal(await controls.change('/_fake/jobs/stop', sent({ job: 'sweep' }), run), false)
  })
})
