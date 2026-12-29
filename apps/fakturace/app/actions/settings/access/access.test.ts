import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { describe, it } from 'remix/test'

import { createAccessGroupStore } from '../../../data/access-groups.server.ts'
import { createInvoiceRepository } from '../../../data/invoice-repository.server.ts'
import { FAKE_ACCOUNTS, FAKE_GROUP } from '../../../fake-people.ts'
import { routes } from '../../../routes.ts'
import { startTestApp } from '../../../test-app.server.ts'

/* _Přístup_ (`9a`, `9m`) through the whole app, as an administrator who is a member too. */

const SETTINGS = routes.settings.index.href()
const { access } = routes.settings
const PAGE = { Accept: 'text/html' }

type TestApp = Awaited<ReturnType<typeof startTestApp>>

async function inSettings(
  run: (
    page: Omit<TestApp, 'browser'> & {
      browser: ReturnType<TestApp['browser']>
      send: (path: string, fields?: Record<string, string>) => Promise<Response>
    },
  ) => Promise<void>,
  account = FAKE_ACCOUNTS.editor,
): Promise<void> {
  let app = await startTestApp()
  try {
    let browser = app.browser()
    await browser.signIn(account)
    let _csrf = await browser.csrfToken(SETTINGS)
    let send = (path: string, fields: Record<string, string> = {}) =>
      browser.post(path, { _csrf, ...fields }, undefined, PAGE)
    await run({ ...app, browser, send })
  } finally {
    await app.close()
  }
}

describe('Přístup', () => {
  it('lists the groups and the administrators, and removes neither oneself nor the last', async () => {
    await inSettings(async ({ browser, database, send }) => {
      let page = await textOf(browser.get(SETTINGS))
      assert.ok(page.includes(FAKE_GROUP))
      let administrators = createAdministratorStore(database())
      let listed = await administrators.list()
      let self = listed.find(({ email }) => email === FAKE_ACCOUNTS.editor.email)!
      let other = listed.find(({ email }) => email === FAKE_ACCOUNTS.administrator.email)!
      assert.ok(page.includes(access.askRemoveAdministrator.href({ id: other.id })))
      assert.equal(page.includes(access.askRemoveAdministrator.href({ id: self.id })), false)

      await send(access.removeAdministrator.href({ id: self.id }))
      assert.equal((await administrators.list()).length, 2)

      let question = await textOf(browser.get(access.askRemoveAdministrator.href({ id: other.id })))
      assert.match(question, /Odebrat správce\?/)
      assert.match(question, /K fakturám se dál dostane, pokud je v některé ze skupin/)
      let removed = await send(access.removeAdministrator.href({ id: other.id }))
      assert.equal(removed.headers.get('Location'), SETTINGS)
      assert.deepEqual(
        (await administrators.list()).map(({ email }) => email),
        [self.email],
      )
    })
  })

  it('adds an administrator and says so on the page', async () => {
    await inSettings(async ({ browser, send }) => {
      let { email } = FAKE_ACCOUNTS.colleague

      let added = await send(access.add.href(), { email, kind: 'account' })

      assert.equal(added.headers.get('Location'), SETTINGS)
      let page = await textOf(browser.get(SETTINGS))
      assert.ok(
        page.includes(`Účet ${email} je správcem.`) || page.includes(`${email} je správcem.`),
      )
    })
  })

  it('refuses at the field what it cannot add, and keeps what was typed', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    await inSettings(async ({ membership, send }) => {
      let refusedWith = async (kind: string, email: string) => {
        let refused = await send(access.add.href(), { email, kind })
        assert.equal(refused.status, 400, email)
        let page = await textOf(refused)
        assert.ok(page.includes(`value="${email}"`), email)
        return page
      }

      assert.match(await refusedWith('account', 'eva@external.test'), /na doméně spolku/)
      assert.match(await refusedWith('group', FAKE_GROUP), /už je přidaná/)
      let unknown = 'neznama@vednemesicnik.test'
      assert.match(await refusedWith('group', unknown), /není žádná skupina/)
      membership.setMode('unavailable')
      assert.match(await refusedWith('group', unknown), /Zkuste skupinu přidat za chvíli/)
    })
  })

  it('says what the removal of the last group does, and does it', async () => {
    await inSettings(async ({ browser, database, send }) => {
      let groups = createAccessGroupStore(database())
      let [group] = await groups.list()
      let { id } = group!
      let repository = createInvoiceRepository(database())
      let settings = await repository.getSettings()
      let ask = () => textOf(browser.get(access.askRemoveGroup.href({ id })))

      await repository.saveSettings({ ...settings, signingPersonId: null })
      let withoutSigner = await ask()
      assert.match(withoutSigner, /Odebíráte poslední skupinu v seznamu/)
      assert.doesNotMatch(withoutSigner, /z pravidel opakování/)
      let [signer] = await repository.listPeople()
      await repository.saveSettings({ ...settings, signingPersonId: signer!.id })
      assert.match(await ask(), /Další faktury z pravidel opakování zůstanou jako koncepty/)

      await send(access.removeGroup.href({ id }))

      assert.deepEqual(await groups.list(), [])
    })
  })

  it('leads back from the removal of what is not listed', async () => {
    await inSettings(async ({ browser, send }) => {
      for (let removal of [access.askRemoveAdministrator, access.askRemoveGroup]) {
        let answer = await browser.get(removal.href({ id: 'nic' }))
        assert.equal(answer.headers.get('Location'), SETTINGS)
      }
      let answer = await send(access.removeGroup.href({ id: 'nic' }))
      assert.equal(answer.headers.get('Location'), SETTINGS)
    })
  })

  it('answers which groups the service does not know', async () => {
    await inSettings(async ({ membership, send }) => {
      let known = await send(access.checkGroups.href())
      assert.deepEqual(await known.json(), { unknownGroups: [] })

      membership.setMode('unknown-group')
      let unknown = await send(access.checkGroups.href())
      assert.deepEqual(await unknown.json(), { unknownGroups: [FAKE_GROUP] })
    })
  })

  it('tells an administrator outside the groups why their panel holds Settings alone', async () => {
    await inSettings(async ({ browser, database, send }) => {
      assert.match(await textOf(browser.get(SETTINGS)), /Faktury a odběratele teď nevidíte/)

      let [group] = await createAccessGroupStore(database()).list()
      await send(access.removeGroup.href({ id: group!.id }))
      let page = await textOf(browser.get(SETTINGS))
      assert.doesNotMatch(page, /Faktury a odběratele teď nevidíte/)
      assert.match(page, /Zatím žádná\. Dokud nějakou/)
    }, FAKE_ACCOUNTS.administrator)
  })
})
