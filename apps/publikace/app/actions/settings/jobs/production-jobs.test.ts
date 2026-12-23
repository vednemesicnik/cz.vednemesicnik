import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { APP_JOBS } from '../../../domain/jobs.ts'
import { createTestApp } from '../../../test-app.server.ts'

const MARIE = 'marie@vednemesicnik.test'

describe('Úlohy na pozadí in production', () => {
  it('list every job of the app’s own, each with its page and its start', async () => {
    let app = await createTestApp({
      environment: {
        ACTIVITY_LINK_SECRET: 'the-activity-secret-of-the-test-0000',
        APP_ORIGIN: 'https://publikace.vednemesicnik.test',
        NODE_ENV: 'production',
        SESSION_SECRET: 'fake-session-secret',
      },
    })
    try {
      await app.directory.seedInitialAdmin(MARIE, Temporal.Now.instant())
      let browser = app.browser()
      await browser.signInAs(MARIE, 'Marie Horáková')
      let html = await (await browser.get('/settings/jobs')).text()
      for (let { key: job } of APP_JOBS) {
        assert.ok(html.includes(`action="/settings/jobs/${job}/start"`), job)
        assert.equal((await browser.get(`/settings/jobs/${job}`)).status, 200, job)
      }
    } finally {
      await app.close()
    }
  })
})
