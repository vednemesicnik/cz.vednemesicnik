import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { describe, it } from 'remix/test'

import { createJobRunStore } from '../data/job-runs.server.ts'
import { ACTIVITY_CHECK_BANNER, ACTIVITY_CHECK_JOB } from '../domain/activity-check.ts'
import { PROOFREADING_DIGEST_JOB } from '../domain/proofreading-digest.ts'
import { textOf } from '../plain-text.ts'
import { createTestApp } from '../test-app.server.ts'

const MARIE = 'marie@vednemesicnik.test'

describe('a job not released yet, in production', () => {
  it('is neither listed nor has a page or a start, and its failures raise no banner', async () => {
    let environment = {
      APP_ORIGIN: 'https://publikace.vednemesicnik.test',
      NODE_ENV: 'production',
      SESSION_SECRET: 'fake-session-secret',
    }
    let app = await createTestApp({ environment })
    try {
      await app.directory.seedInitialAdmin(MARIE, Temporal.Now.instant())
      let runs = createJobRunStore(app.database)
      for (let minutesAgo of [2, 1]) {
        let at = Temporal.Now.instant().subtract({ minutes: minutesAgo })
        let runKey = newKey()
        await runs.start({ at, intervalMinutes: 1440, job: ACTIVITY_CHECK_JOB, runKey })
        await runs.finish(ACTIVITY_CHECK_JOB, runKey, { at, error: 'timeout', outcome: 'failed' })
      }
      let browser = app.browser()
      await browser.signInAs(MARIE, 'Marie Horáková')
      let page = `/settings/jobs/${ACTIVITY_CHECK_JOB}`
      let list = await (await browser.get('/settings/jobs')).text()
      assert.ok(list.includes(PROOFREADING_DIGEST_JOB))
      assert.equal(list.includes(ACTIVITY_CHECK_JOB), false)
      assert.equal(textOf(list).includes(ACTIVITY_CHECK_BANNER), false)
      assert.ok(textOf(await (await browser.get('/settings')).text()).includes('5 úloh'))
      assert.equal((await browser.get(page)).status, 404)
      assert.equal((await browser.post(`${page}/start`, {}, '/settings/jobs')).status, 404)
    } finally {
      await app.close()
    }
  })
})
