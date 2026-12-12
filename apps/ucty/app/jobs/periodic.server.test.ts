import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { startPeriodicJob } from './periodic.server.ts'

describe('a periodic job', () => {
  it('reports a run that throws before its promise and still stops', async (t) => {
    let reported: unknown[] = []
    t.mock.method(console, 'error', () => {})
    let job = startPeriodicJob(
      () => {
        throw new Error('the database is closed')
      },
      {
        failure: 'Nothing was swept',
        intervalMs: 60_000,
        reportError: (error) => reported.push(error),
      },
    )
    await job.stop()

    assert.equal(reported.length, 1)
    assert.match(String(reported[0]), /the database is closed/)
  })

  it('never starts a run while the one before is still going', async () => {
    let runs = 0
    let finish = () => {}
    let job = startPeriodicJob(
      () => {
        runs += 1
        return new Promise<void>((resolve) => {
          finish = resolve
        })
      },
      { failure: 'Nothing was swept', intervalMs: 5, reportError: () => {} },
    )
    await new Promise((resolve) => setTimeout(resolve, 30))
    assert.equal(runs, 1)

    finish()
    await job.stop()
  })
})
