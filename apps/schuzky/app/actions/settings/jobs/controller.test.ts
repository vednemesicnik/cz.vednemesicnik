import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { JOBS } from '../../../jobs/jobs.ts'
import { routes } from '../../../routes.ts'
import { EVA, MARIE, startTestApp, type TestApp, textOf } from '../../../test-app.server.ts'

const JOBS_PATH = routes.settings.jobs.index.href()
const SESSIONS_PATH = routes.settings.jobs.show.href({ job: 'session-sweep' })
const START_PATH = routes.settings.jobs.start.href({ job: 'session-sweep' })
/** The banner's action, which no other part of a page but Settings has. */
const BANNER_ACTION = /Zobrazit úlohy/

let testApp: TestApp

async function signedIn(account = MARIE) {
  let browser = testApp.browser()
  await browser.signIn(account)
  return browser
}

/** Runs the job by its schedule so that it fails. */
async function fail(job: 'limit-sweep' | 'session-sweep', times: number) {
  testApp.failingJobs.add(job)
  for (let run = 0; run < times; run += 1) await testApp.app.runJob(job)
  testApp.failingJobs.delete(job)
}

describe('Úlohy na pozadí (16d)', () => {
  beforeEach(async () => {
    testApp = await startTestApp('jobs')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('lists the jobs, the one that ran with its time and its tag', async () => {
    let browser = await signedIn()
    await testApp.app.runJob('session-sweep')
    let html = await textOf(browser.get(JOBS_PATH))

    assert.match(html, /Úklid přihlášení/)
    assert.match(html, /denně 3:00/)
    /* The app knows when a job runs before its first run. */
    assert.match(html, /každou hodinu/)
    assert.match(html, /V pořádku/)
    assert.match(html, /další (zítra )?ve 3:00/)
    assert.match(html, /Zatím se neohlásila/)
  })

  it('sums the jobs up in Settings, with the way to them', async () => {
    let browser = await signedIn()
    for (let { key } of JOBS) await testApp.app.runJob(key)
    let html = await textOf(browser.get(routes.settings.index.href()))
    assert.match(html, /6 úloh · všechny v pořádku\./)
    assert.ok(html.includes(`href="${JOBS_PATH}"`))
  })

  it('is an administrator’s alone', async () => {
    let browser = await signedIn(EVA)
    for (let path of [JOBS_PATH, SESSIONS_PATH]) {
      assert.equal((await browser.get(path)).headers.get('Location'), '/')
    }
    let token = await browser.csrfToken('/')
    let refused = await browser.post(START_PATH, { _csrf: token })
    assert.equal(refused.headers.get('Location'), '/')
    let admin = await signedIn()
    assert.match(await textOf(admin.get(SESSIONS_PATH)), /se zatím neohlásila/)
  })

  it('starts a job by hand and names who did in its history', async () => {
    let browser = await signedIn()
    let token = await browser.csrfToken(SESSIONS_PATH)
    let response = await browser.post(START_PATH, { _csrf: token, from: 'job' })
    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), SESSIONS_PATH)

    let html = ''
    while (!html.includes('Skončila bez chyby')) html = await textOf(browser.get(SESSIONS_PATH))
    assert.match(html, /Spuštěno ručně\. Skončila bez chyby/)
    assert.match(html, /Marie Horáková/)

    let fromTable = await browser.post(START_PATH, { _csrf: token })
    assert.equal(fromTable.headers.get('Location'), JOBS_PATH)
  })

  it('knows no other job', async () => {
    let browser = await signedIn()
    let token = await browser.csrfToken(JOBS_PATH)
    let unknown = routes.settings.jobs.show.href({ job: 'record' })
    assert.equal((await browser.get(unknown)).status, 404)
    let started = routes.settings.jobs.start.href({ job: 'record' })
    assert.equal((await browser.post(started, { _csrf: token })).status, 404)
  })

  it('says of a failed run what holds, with its technical text', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let browser = await signedIn()
    await fail('session-sweep', 1)
    let html = await textOf(browser.get(SESSIONS_PATH))
    assert.match(html, /Úloha skončila s chybou\./)
    assert.match(html, /Další běh je naplánovaný na (zítřek ve )?3:00\./)
    assert.match(html, /The job failed on purpose/)
    assert.doesNotMatch(html, BANNER_ACTION)
  })

  it('puts the banner over every screen of an administrator after two failures in a row', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let browser = await signedIn()
    await fail('session-sweep', 2)

    let home = await textOf(browser.get('/'))
    assert.match(home, BANNER_ACTION)
    assert.match(home, /Záznamy o přihlášeních, která už neplatí/)
    /* On the table itself the banner has no action. */
    let table = await textOf(browser.get(JOBS_PATH))
    assert.match(table, /Záznamy o přihlášeních, která už neplatí/)
    assert.doesNotMatch(table, BANNER_ACTION)
    let member = await signedIn(EVA)
    assert.doesNotMatch(await textOf(member.get('/')), BANNER_ACTION)

    await fail('limit-sweep', 2)
    assert.match(await textOf(browser.get('/')), /U několika úloh na pozadí/)
    await testApp.app.runJob('session-sweep')
    await testApp.app.runJob('limit-sweep')
    assert.doesNotMatch(await textOf(browser.get('/')), BANNER_ACTION)
  })
})
