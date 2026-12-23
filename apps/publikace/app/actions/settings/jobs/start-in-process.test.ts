import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createJobRunStore } from '../../../data/job-runs.server.ts'
import { textOf } from '../../../plain-text.ts'
import { seedFinalVersion } from '../../../seed-approval-runs.server.ts'
import {
  connectDriveAccount,
  createTestApp,
  seedArticle,
  seedIssue,
} from '../../../test-app.server.ts'

const MARIE = 'marie@vednemesicnik.test'
const PROOFREADER = 'petra@vednemesicnik.test'

async function setup() {
  let app = await createTestApp()
  await app.directory.seedInitialAdmin(MARIE, Temporal.Now.instant())
  let browser = app.browser()
  await browser.signInAs(MARIE, 'Marie Horáková')
  return { app, browser, runs: createJobRunStore(app.database) }
}

describe('what Spustit teď runs (14d, 14e)', () => {
  const DIGEST = '/settings/jobs/proofreading-digest'

  it('runs it once, and names who started it', async () => {
    let { app, browser, runs } = await setup()
    try {
      let response = await browser.post(`${DIGEST}/start`, { from: 'job' }, DIGEST)
      assert.equal(response.status, 303)
      assert.equal(response.headers.get('Location'), DIGEST)
      await app.jobRunner.stop()
      assert.equal((await runs.latest('proofreading-digest'))?.startedBy?.email, MARIE)
      let text = textOf(await (await browser.get(DIGEST)).text()).replaceAll('\u00a0', ' ')
      assert.match(
        text,
        /Spuštěno ručně\. Bez nových nebo zrušených předání k oznámení\. · Marie Horáková/,
      )
    } finally {
      await app.close()
    }
  })

  it('runs the comment digest on the Docs of the app’s account', async () => {
    let { app, browser, runs } = await setup()
    try {
      await connectDriveAccount(app)
      let { docId } = await seedArticle(app, await seedIssue(app))
      app.drive.docComments.comment(docId, 'Tady bych přidal zdroj.', Temporal.Now.instant())
      let page = '/settings/jobs/article-comments'
      await browser.post(`${page}/start`, { from: 'job' }, page)
      await app.jobRunner.stop()
      assert.equal((await runs.latest('article-comments'))?.outcome, 'ok')
      assert.deepEqual(
        app.mail.map((message) => message.to),
        ['tereza.vlkova@external.test'],
      )
      let text = textOf(await (await browser.get(page)).text()).replaceAll('\u00a0', ' ')
      assert.match(text, /Spuštěno ručně\. Poslala 1 e-mail · Marie Horáková/)
    } finally {
      await app.close()
    }
  })

  it('sends the final versions that wait', async () => {
    let { app, browser, runs } = await setup()
    try {
      await connectDriveAccount(app)
      await seedFinalVersion(app, await seedArticle(app, await seedIssue(app)))
      let page = '/settings/jobs/approval-send'
      await browser.post(`${page}/start`, { from: 'job' }, page)
      await app.jobRunner.stop()
      assert.equal((await runs.latest('approval-send'))?.outcome, 'ok')
      assert.deepEqual(
        app.mail.map((message) => message.to),
        ['tereza.vlkova@external.test'],
      )
      let text = textOf(await (await browser.get(page)).text()).replaceAll('\u00a0', ' ')
      assert.match(text, /Spuštěno ručně\. Skončila bez chyby · Marie Horáková/)
    } finally {
      await app.close()
    }
  })

  it('starts nothing while a run is open', async () => {
    let { app, browser, runs } = await setup()
    try {
      let at = Temporal.Now.instant()
      await runs.start({ at, intervalMinutes: 1440, job: 'proofreading-digest', runKey: 'r-1' })
      await browser.post(`${DIGEST}/start`, {}, '/settings/jobs')
      await app.jobRunner.stop()
      assert.equal((await runs.latestRuns('proofreading-digest', 5)).length, 1)
    } finally {
      await app.close()
    }
  })

  it('refuses a form without the token, a proofreader, and somebody not signed in', async () => {
    let { app, browser, runs } = await setup()
    try {
      let forged = await browser.post(`${DIGEST}/start`, { _csrf: 'forged' }, '/settings/jobs')
      assert.equal(forged.status, 403)
      let proofreader = app.browser()
      await proofreader.signInAs(PROOFREADER, 'Petra Korektorová', undefined, {
        isEditor: false,
        isProofreader: true,
      })
      let refused = await proofreader.post(`${DIGEST}/start`, {}, '/proofreading')
      assert.equal(refused.status, 403)
      await app.browser().post(`${DIGEST}/start`, {}, '/sign-in')
      await app.jobRunner.stop()
      assert.equal(await runs.latest('proofreading-digest'), null)
    } finally {
      await app.close()
    }
  })
})
