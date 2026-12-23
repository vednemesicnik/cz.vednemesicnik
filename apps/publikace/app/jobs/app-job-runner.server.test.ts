import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { ignoreErrors } from '@vednemesicnik/server-kit/report.ts'
import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { createArticleStore } from '../data/articles.server.ts'
import { createJobRunStore } from '../data/job-runs.server.ts'
import { ACTIVITY_CHECK_JOB } from '../domain/activity-check.ts'
import { PROOFREADING_DIGEST_JOB } from '../domain/proofreading-digest.ts'
import type { ArticleSetup } from '../drive/article-setup.server.ts'
import { createTestApp, TEST_ENVIRONMENT, type TestApp } from '../test-app.server.ts'
import { createAppJobRunner } from './app-job-runner.server.ts'

const MARIE = { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' }

let app: TestApp

function runnerIn(nodeEnvironment: 'production' | 'test') {
  let setup = {
    articles: createArticleStore(app.database),
    mailer: async () => ({ ok: true as const }),
    now: () => Temporal.Now.instant(),
    origin: 'https://publikace.vednemesicnik.test',
    reportError: ignoreErrors,
  } as unknown as ArticleSetup
  return createAppJobRunner(setup, {
    database: app.database,
    domain: 'vednemesicnik.test',
    environment: { ...TEST_ENVIRONMENT, NODE_ENV: nodeEnvironment },
  })
}

describe('createAppJobRunner', () => {
  beforeEach(async () => {
    app = await createTestApp()
  })

  afterEach(async () => {
    await app.close()
  })

  it('waits for a quiet window before a run in production, which a stop ends', async () => {
    let runs = createJobRunStore(app.database)
    let runner = runnerIn('production')
    await runner.runNow(PROOFREADING_DIGEST_JOB, MARIE)
    await new Promise((resolve) => setTimeout(resolve, 50))
    assert.equal(await runs.latest(PROOFREADING_DIGEST_JOB), null)
    await runner.stop()
    assert.equal(await runs.latest(PROOFREADING_DIGEST_JOB), null)
  })

  it('runs at once elsewhere, where nothing is measured', async () => {
    let runs = createJobRunStore(app.database)
    let runner = runnerIn('test')
    await runner.runNow(PROOFREADING_DIGEST_JOB, MARIE)
    await runner.stop()
    assert.equal((await runs.latest(PROOFREADING_DIGEST_JOB))?.outcome, 'ok')
    let row = await measurementOf()
    assert.equal(row, null)
  })

  it('has the activity question only where unreleased work shows', async () => {
    let runs = createJobRunStore(app.database)
    let production = runnerIn('production')
    await assert.rejects(() => production.runScheduled(ACTIVITY_CHECK_JOB))
    await production.stop()
    assert.equal(await runs.latest(ACTIVITY_CHECK_JOB), null)

    let runner = runnerIn('test')
    await runner.runScheduled(ACTIVITY_CHECK_JOB)
    await runner.stop()
    assert.equal((await runs.latest(ACTIVITY_CHECK_JOB))?.outcome, 'ok')
  })

  it('has a place for the figures in its database', async () => {
    let runs = createJobRunStore(app.database)
    let at = Temporal.Instant.from('2026-12-14T06:00:00Z')
    let job = PROOFREADING_DIGEST_JOB
    await runs.start({ at, intervalMinutes: 1440, job, runKey: 'measured' })
    let measurement = '{"quiet":null}'
    await runs.finish(job, 'measured', {
      at,
      error: null,
      measurement,
      outcome: 'ok',
      summary: null,
    })
    assert.equal(await measurementOf(), measurement)
  })
})

async function measurementOf(): Promise<unknown> {
  let { rows } = await app.database.exec(sql`SELECT measurement FROM job_runs`)
  return rows?.[0]?.['measurement']
}
