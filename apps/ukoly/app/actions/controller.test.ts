import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { TestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { DatabaseSync } from 'node:sqlite'
import { after, before, describe, it } from 'remix/test'

import { createSignedInUntilCookie } from '../auth/session.server.ts'
import { stamp } from '../domain/time.ts'
import { routes } from '../routes.ts'
import {
  addBoard,
  ENVIRONMENT,
  EVA,
  JANA,
  MARIE,
  PETR,
  startTestApp,
  type TestApp,
  textOf,
  TOMAS,
} from '../test-app.server.ts'

let testApp: TestApp

const HOME = routes.home.href()
const REDAKCE = routes.board.href({ key: 'redakce' })
const SEFREDAKCE = routes.board.href({ key: 'sefredakce' })

async function signedIn(account: Parameters<TestBrowser['signIn']>[0]): Promise<TestBrowser> {
  let browser = testApp.browser()
  await browser.signIn(account)
  return browser
}

/** Runs `check` on an app that keeps no answer yet, while the script answers about a group so. */
async function whileUnavailable(
  groups: readonly string[],
  check: () => Promise<void>,
): Promise<void> {
  await testApp.close()
  await start()
  for (let group of groups) testApp.membership.setGroupMode(group, 'unavailable')
  await check()
}

/** The app with three boards, the last of them closed. */
async function start(): Promise<void> {
  testApp = await startTestApp('pages')
  let marie = await signedIn(MARIE)
  await addBoard(marie, { group: 'vsichni', key: 'spolek', name: 'Spolek' })
  await addBoard(marie, { group: 'sefredaktorstvo', key: 'sefredakce', name: 'Šéfredakce' })
  await addBoard(marie, { group: 'redakce', key: 'redakce', name: 'Redakce' })
  let token = await marie.csrfToken(routes.settings.index.href())
  await marie.post(routes.settings.boards.close.href({ key: 'redakce' }), { _csrf: token })
}

describe('signing in to Úkoly', () => {
  before(start)
  after(() => testApp.close())

  it('sends somebody not signed in to Google silently, keeping where they were going', async () => {
    let response = await testApp.browser().get(REDAKCE)

    assert.equal(response.status, 303)
    assert.equal(
      response.headers.get('Location'),
      `${routes.google.start.href()}?${new URLSearchParams({ silent: '1', redirectTo: REDAKCE })}`,
    )
  })

  it('lets in the account Google holds, without the sign-in page', async () => {
    testApp.google.answerAs(JANA)
    testApp.google.answerSilentlyAs('account')
    try {
      let { path, response } = await testApp.browser().follow(HOME)
      assert.equal(path, HOME)
      assert.match(await textOf(response), /Jana Nováková/)
    } finally {
      testApp.google.answerSilentlyAs('login_required')
    }
  })

  it('refuses an account off the domain with the apps’ shared sentence', async () => {
    let browser = testApp.browser()
    let returned = await browser.signIn(PETR)
    let page = await textOf(browser.get(returned.headers.get('Location') ?? ''))

    assert.match(page, /Přihlášení do Úkolů/)
    assert.match(page, /@vednemesicnik\.test/)
    assert.equal((await browser.get(HOME)).status, 303)
  })

  it('tells a sign-in that ran out, and keeps where it was headed', async () => {
    let browser = await signedIn(JANA)
    browser.forgetCookie('ukoly_session')
    let past = Temporal.Now.instant().subtract({ hours: 1 })
    browser.keepCookie(await createSignedInUntilCookie(ENVIRONMENT).serialize(stamp(past)))

    let response = await browser.get(REDAKCE)
    let location = `${routes.signIn.href()}?${new URLSearchParams({ redirectTo: REDAKCE, error: 'expired' })}`
    assert.equal(response.headers.get('Location'), location)
    assert.match(await textOf(browser.get(location)), /Přihlášení vypršelo\./)
  })

  it('signs out by a form onto the signed-out card', async () => {
    let browser = await signedIn(JANA)
    let token = await browser.csrfToken(HOME)

    let out = await browser.post(routes.signOut.href(), { _csrf: token })
    assert.equal(out.status, 303)
    assert.match(
      await textOf(browser.get(out.headers.get('Location') ?? '')),
      /<title>Odhlášeno · Úkoly<\/title>/,
    )
    assert.equal((await browser.get(HOME)).status, 303)
  })

  it('links the manual under Odhlásit se, in the panel and the menu, and not on the sign-in', async () => {
    let signIn = await textOf(testApp.browser().get(routes.signIn.href()))
    assert.doesNotMatch(signIn, /href="\/manual/)

    let home = await textOf((await signedIn(JANA)).get(HOME))
    let rows = home.match(/Odhlásit se<\/button><\/form><a data-panel-manual="" href="\/manual"/g)
    assert.equal(rows?.length, 2)
  })

  it('refuses a form from another site', async () => {
    let browser = await signedIn(JANA)
    let token = await browser.csrfToken(HOME)

    let response = await browser.post(
      routes.signOut.href(),
      { _csrf: token },
      'https://elsewhere.external.test',
    )
    assert.equal(response.status, 403)
  })

  it('takes a session whose person is gone for nobody’s', async () => {
    let browser = await signedIn(EVA)
    let connection = new DatabaseSync(testApp.databaseFile)
    try {
      connection.prepare('DELETE FROM people WHERE email = ?').run(EVA.email)
    } finally {
      connection.close()
    }

    assert.equal((await browser.get(HOME)).status, 303)
  })

  it('answers 413 to a form over 256 KiB', async () => {
    let browser = await signedIn(JANA)
    let token = await browser.csrfToken(HOME)

    let response = await browser.post(routes.signOut.href(), {
      _csrf: token,
      text: 'a'.repeat(256 * 1024),
    })
    assert.equal(response.status, 413)
  })
})

describe('the overview and the boards of Úkoly', () => {
  before(start)
  after(() => testApp.close())

  it('lists the boards of the person’s groups, the closed one last and to read only', async () => {
    let page = await textOf((await signedIn(JANA)).get(HOME))

    let listed = [...page.matchAll(/data-record-row-title=""[^>]*>([^<]+)</g)].map(
      ([, name]) => name,
    )
    assert.deepEqual(listed, ['Spolek', 'Redakce'])
    assert.match(page, /zavřená \d+\. \d+\. \d{4} · jen ke čtení/)
    assert.doesNotMatch(page, /Šéfredakce|Nastavení|Nemáte žádnou nástěnku/)
  })

  it('puts the open boards into the panel, and Settings for an administrator only', async () => {
    let page = await textOf((await signedIn(MARIE)).get(HOME))
    let [panel = ''] = /<nav[\s\S]*?<\/nav>/.exec(page) ?? []

    assert.match(panel, /href="\/boards\/spolek"/)
    assert.doesNotMatch(panel, /href="\/boards\/redakce"/)
    assert.match(panel, /Nastavení/)
  })

  it('tells somebody in no group whom to write to (10b)', async () => {
    let page = await textOf((await signedIn(EVA)).get(HOME))

    assert.match(page, /Nemáte žádnou nástěnku/)
    assert.match(page, /href="mailto:admin@vednemesicnik\.test"/)
  })

  it('opens a board to its members and to every administrator', async () => {
    for (let [account, path] of [
      [JANA, REDAKCE],
      [TOMAS, SEFREDAKCE],
      [MARIE, SEFREDAKCE],
    ] as const) {
      assert.equal((await (await signedIn(account)).get(path)).status, 200, path)
    }
  })

  it('answers a board of another group as one that does not exist', async () => {
    let jana = await signedIn(JANA)
    let foreign = await jana.get(SEFREDAKCE)
    let unknown = await jana.get(routes.board.href({ key: 'nic' }))

    assert.equal(foreign.status, 404)
    assert.equal(unknown.status, 404)
    assert.equal(await foreign.text(), await unknown.text())
  })
})

describe('a group that cannot be checked (10c)', () => {
  before(start)
  after(() => testApp.close())

  it('says a board may be missing over those that could be checked', async () => {
    await whileUnavailable(['sefredaktorstvo@vednemesicnik.test'], async () => {
      let tomas = await signedIn(TOMAS)
      let page = await textOf(tomas.get(HOME))

      assert.match(page, /Na přehledu mohou chybět nástěnky/)
      assert.match(page, /href="\/\?retry=1"/)
      assert.match(page, /data-record-row-title=""[^>]*>Spolek</)
      assert.doesNotMatch(page, /Šéfredakce/)
    })
  })

  it('never says that the person has no board', async () => {
    let groups = ['vsichni', 'sefredaktorstvo', 'redakce'].map(
      (group) => `${group}@vednemesicnik.test`,
    )
    await whileUnavailable(groups, async () => {
      let eva = await signedIn(EVA)
      let response = await eva.get(HOME)
      let page = await textOf(response)

      assert.equal(response.status, 200)
      assert.match(page, /Na přehledu mohou chybět nástěnky/)
      assert.doesNotMatch(page, /Nemáte žádnou nástěnku/)
    })
  })

  it('answers a foreign board and an unknown key alike', async () => {
    await whileUnavailable(['sefredaktorstvo@vednemesicnik.test'], async () => {
      let eva = await signedIn(EVA)
      let pages = await Promise.all(
        ['sefredakce', 'spolek', 'nic'].map(async (key) => {
          let response = await eva.get(`${routes.board.href({ key })}?solver=me`)
          assert.equal(response.status, 200, key)
          /* The ids of islands and gradients are random in every answer. */
          return (await textOf(response))
            .replaceAll(key, 'KEY')
            .replace(/\b[hs][\da-f]{8}\b/g, 'ID')
        }),
      )
      assert.equal(new Set(pages).size, 1)
    })
  })

  it('names no board on its page, and lets an administrator in', async () => {
    await whileUnavailable(['sefredaktorstvo@vednemesicnik.test'], async () => {
      let page = await textOf((await signedIn(JANA)).get(`${SEFREDAKCE}?solver=me`))
      assert.match(page, /Členství teď nelze ověřit/)
      assert.match(page, /href="\/boards\/sefredakce\?solver=me&(amp;)?retry=1"/)
      assert.match(page, /<title>Úkoly<\/title>/)
      assert.doesNotMatch(page, /Šéfredakce/)

      assert.match(await textOf((await signedIn(MARIE)).get(SEFREDAKCE)), /Šéfredakce/)
    })
  })
})
