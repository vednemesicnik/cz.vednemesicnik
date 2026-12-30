import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { FAKE_ACCOUNTS } from '../../../fake-people.ts'
import type { JobKey } from '../../../jobs/jobs.ts'
import { routes } from '../../../routes.ts'
import { APP_ACCOUNT, startTestApp } from '../../../test-app.server.ts'

const { jobs } = routes.settings
const JOBS_PATH = jobs.index.href()
const SWEEP_PATH = jobs.show.href({ job: 'session-sweep' })
const START_PATH = jobs.start.href({ job: 'session-sweep' })
const HOME = routes.invoices.index.href()
/** The banner's action, which no other part of a page but Settings has. */
const BANNER_ACTION = /Zobrazit úlohy/

let app: Awaited<ReturnType<typeof startTestApp>>

async function signedIn(account = FAKE_ACCOUNTS.editor) {
  let browser = app.browser()
  await browser.signIn(account)
  return browser
}

/** Runs the job by its schedule so that it fails. */
async function fail(job: JobKey, times: number) {
  app.failingJobs.add(job)
  for (let run = 0; run < times; run += 1) await app.runJob(job)
  app.failingJobs.delete(job)
}

describe('Úlohy na pozadí (9l)', () => {
  beforeEach(async () => {
    app = await startTestApp()
  })

  afterEach(() => app.close())

  it('lists the jobs, the one that ran with its tag, and sums them up in Settings', async () => {
    let browser = await signedIn()
    await app.runJob('session-sweep')

    let table = await textOf(browser.get(JOBS_PATH))
    for (let name of [
      'Opakované faktury',
      'Nedoručené e‑maily',
      'Tabulka pro účetní',
      'Úklid přihlášení',
    ]) {
      assert.ok(table.includes(name), name)
    }
    assert.match(table, /V pořádku/)
    assert.match(table, /Zatím se neohlásila/)

    let settings = await textOf(browser.get(routes.settings.index.href()))
    assert.match(settings, /4 úlohy/)
    assert.ok(settings.includes(`href="${JOBS_PATH}"`))
  })

  it('is an administrator’s alone, the start above all', async () => {
    let browser = await signedIn(FAKE_ACCOUNTS.colleague)
    for (let path of [JOBS_PATH, SWEEP_PATH]) {
      assert.equal((await browser.get(path)).status, 404, path)
    }
    let _csrf = await browser.csrfToken(routes.signature.index.href())
    let refused = await browser.post(START_PATH, { _csrf })
    assert.equal(refused.headers.get('Location'), HOME)

    let administrator = await signedIn()
    assert.match(await textOf(administrator.get(SWEEP_PATH)), /se zatím neohlásila/)
  })

  it('starts a job by hand and names who did in its history', async () => {
    let browser = await signedIn()
    let _csrf = await browser.csrfToken(SWEEP_PATH)
    let response = await browser.post(START_PATH, { _csrf, from: 'job' })
    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), SWEEP_PATH)

    let html = ''
    while (!html.includes('Skončila bez chyby')) html = await textOf(browser.get(SWEEP_PATH))
    assert.match(html, /Spuštěno ručně\./)
    assert.ok(html.includes(FAKE_ACCOUNTS.editor.name))

    let fromTable = await browser.post(START_PATH, { _csrf })
    assert.equal(fromTable.headers.get('Location'), JOBS_PATH)
  })

  it('knows no other job', async () => {
    let browser = await signedIn()
    let _csrf = await browser.csrfToken(JOBS_PATH)
    assert.equal((await browser.get(jobs.show.href({ job: 'reminders' }))).status, 404)
    let started = await browser.post(jobs.start.href({ job: 'reminders' }), { _csrf })
    assert.equal(started.status, 404)
  })

  it('says of a failed run what holds', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let browser = await signedIn()
    await fail('session-sweep', 1)

    let html = await textOf(browser.get(SWEEP_PATH))
    assert.match(html, /Úloha skončila s chybou\. Některé záznamy mohly v aplikaci zůstat\./)
    assert.doesNotMatch(html, BANNER_ACTION)
  })

  it('puts the banner over an administrator’s pages after two failures in a row', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let browser = await signedIn()
    await fail('session-sweep', 2)

    let home = await textOf(browser.get(HOME))
    assert.match(home, BANNER_ACTION)
    assert.match(home, /Záznamy o přihlášeních, která už neplatí/)
    /* On the table itself the banner has no action. */
    let table = await textOf(browser.get(JOBS_PATH))
    assert.match(table, /Záznamy o přihlášeních, která už neplatí/)
    assert.doesNotMatch(table, BANNER_ACTION)
    let member = await signedIn(FAKE_ACCOUNTS.colleague)
    assert.doesNotMatch(await textOf(member.get(HOME)), BANNER_ACTION)

    await app.runJob('session-sweep')
    assert.doesNotMatch(await textOf(browser.get(HOME)), BANNER_ACTION)
  })

  it('leaves the accountant’s sheet to the banner of the account while that is not connected', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let browser = await signedIn()
    await fail('accounting', 2)

    let home = await textOf(browser.get(HOME))
    assert.ok(home.includes(APP_ACCOUNT.split('@')[0]!))
    assert.doesNotMatch(home, BANNER_ACTION)
  })
})
