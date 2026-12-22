import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createRosterStore, type RosterStore } from '../../data/roster.server.ts'
import { now } from '../../domain/time.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { CONTACTS_CSV, LATER_CONTACTS_CSV, ROLES_CSV } from '../../seed-roster.server.ts'
import { createTestApp, seedAdmin, type TestApp, type TestBrowser } from '../../test-app.server.ts'

const MARIE = 'marie@vednemesicnik.test'
const PAGE = '/newsroom/import'

async function withAdministrator(
  run: (browser: TestBrowser, store: RosterStore, app: TestApp) => Promise<void>,
): Promise<void> {
  let app = await createTestApp()
  try {
    await seedAdmin(app, MARIE)
    let browser = app.browser()
    await browser.signInAs(MARIE, 'Marie Horáková')
    await run(browser, createRosterStore(app.database), app)
  } finally {
    await app.close()
  }
}

/** Sends the two files as the page's form does; `null` is a field left empty. */
async function send(
  browser: TestBrowser,
  contacts: File | null,
  roles: File | null,
  tokenPage = PAGE,
): Promise<Response> {
  let page = await (await browser.get(tokenPage)).text()
  let form = new FormData()
  form.set('_csrf', /name="_csrf" type="hidden" value="([^"]+)"/.exec(page)?.[1] ?? '')
  form.set('contacts', contacts ?? new File([], ''))
  form.set('roles', roles ?? new File([], ''))
  let encoded = new Response(form)
  /* A browser names an empty field `filename=""`, which Node's encoder leaves out. */
  let body = (await encoded.text()).replace(
    /(name="(?:contacts|roles)")\r\n/g,
    '$1; filename=""\r\n',
  )
  return browser.sendBytes(PAGE, new TextEncoder().encode(body), {
    'Content-Type': encoded.headers.get('Content-Type') ?? '',
  })
}

function csv(content: string, name = 'list.csv'): File {
  return new File([content], name, { type: 'text/csv' })
}

describe('/newsroom/import', () => {
  it('brings the people and the roles, and the same files again bring nobody', () =>
    withAdministrator(async (browser, store) => {
      let answer = await send(browser, csv(CONTACTS_CSV), csv(ROLES_CSV))
      assert.equal(answer.status, 200)
      let html = await textOf(answer)
      assert.match(html, /Převod je hotový/)
      assert.match(html, /Noví lidé · <strong>11<\/strong>/)
      assert.match(html, /Řádky s výhradou · <strong>0<\/strong>/)
      assert.doesNotMatch(html, /Co se stalo/)
      assert.equal((await store.listPeople()).length, 11)
      assert.equal((await store.listRoles()).length, 8)

      html = await textOf(send(browser, csv(CONTACTS_CSV), csv(ROLES_CSV)))
      assert.match(html, /Nikdo nový nepřibyl/)
      assert.match(html, /Už v soupisce · <strong>11<\/strong>/)
      assert.equal((await store.listPeople()).length, 11)
    }))

  it('names the rows it did not take whole', () =>
    withAdministrator(async (browser, store) => {
      await send(browser, csv(CONTACTS_CSV), csv(ROLES_CSV))
      let html = await textOf(send(browser, csv(LATER_CONTACTS_CSV), csv(ROLES_CSV)))
      assert.match(html, /Noví lidé · <strong>2<\/strong>/)
      assert.match(html, /Řádek 14 · Nela Kolářová/)
      assert.match(html, /Řádek 17 · bez jména/)
      assert.match(html, /Adresu vojtech\.holub@external\.test má v soupisce i Vojtěch Holub\./)
      assert.equal((await store.listPeople()).length, 13)
    }))

  it('imports nothing until both files can be read, and asks for both again', () =>
    withAdministrator(async (browser, store) => {
      let empty = await send(browser, null, csv(ROLES_CSV))
      assert.equal(empty.status, 400)
      let html = await textOf(empty)
      assert.match(html, /Vyberte soubor s listem Kontakty\./)
      assert.match(html, /Vyberte znovu oba soubory\./)

      let swapped = await send(browser, csv(ROLES_CSV), csv(CONTACTS_CSV))
      assert.equal(swapped.status, 400)
      assert.equal((await store.listPeople()).length, 0)
      assert.equal((await store.listRoles()).length, 0)
    }))

  it('warns of whom it would bring back only once somebody was erased', () =>
    withAdministrator(async (browser, store) => {
      await send(browser, csv(CONTACTS_CSV), csv(ROLES_CSV))
      assert.doesNotMatch(await textOf(browser.get(PAGE)), /požádali o výmaz/)
      let [person] = await store.listPeople()
      if (person === undefined) throw new Error('Nobody was imported.')
      await store.remove(person.id, now())
      assert.match(await textOf(browser.get(PAGE)), /požádali o výmaz/)
    }))

  it('refuses an editor-in-chief who is no administrator', () =>
    withAdministrator(async (_browser, store, app) => {
      let editor = app.browser()
      await editor.signInAs('jakub@vednemesicnik.test', 'Jakub Novák')
      assert.equal((await editor.get(PAGE)).status, 403)
      let answer = await send(editor, csv(CONTACTS_CSV), csv(ROLES_CSV), '/newsroom')
      assert.equal(answer.status, 303)
      assert.equal((await store.listPeople()).length, 0)
    }))
})
