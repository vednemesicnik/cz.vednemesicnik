import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createRosterStore, type RosterStore } from '../../data/roster.server.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { seedRoster } from '../../seed-roster.server.ts'
import { createTestApp, seedAdmin, type TestApp } from '../../test-app.server.ts'

const MARIE = 'marie@vednemesicnik.test'

async function withPerson(
  run: (app: TestApp, store: RosterStore, id: string) => Promise<void>,
): Promise<void> {
  let app = await createTestApp()
  try {
    await seedAdmin(app, MARIE)
    await seedRoster(app)
    let store = createRosterStore(app.database)
    let person = (await store.listPeople()).find((each) => each.name === 'Eva Adamová')
    if (person === undefined) throw new Error('The person was not seeded.')
    await run(app, store, person.id)
  } finally {
    await app.close()
  }
}

describe('/newsroom/:id/remove', () => {
  it('asks an administrator first and then erases the person', () =>
    withPerson(async (app, store, id) => {
      let browser = app.browser()
      await browser.signInAs(MARIE, 'Marie Horáková')
      let path = `/newsroom/${id}/remove`
      let html = await textOf(browser.get(path))
      assert.match(html, /Odebrat člověka ze soupisky\?/)
      assert.match(html, /eva\.adamova@vednemesicnik\.test/)
      assert.match(html, /Jméno ze stránky redakce na webu zmizí do hodiny\./)
      assert.notEqual(await store.find(id), null)

      let answer = await browser.post(path, {}, path)
      assert.equal(answer.status, 303)
      assert.equal(await store.find(id), null)
      assert.deepEqual((await store.readWhole()).removedIds, [id])
      assert.match(await textOf(browser.get('/newsroom')), /Záznam už v soupisce není\./)
    }))

  it('says nothing of the web about a person who is not on it', () =>
    withPerson(async (app, store) => {
      let browser = app.browser()
      await browser.signInAs(MARIE, 'Marie Horáková')
      let people = await store.listPeople()
      for (let name of ['Klára Dvořáková', 'Alžběta Černá']) {
        let id = people.find((person) => person.name === name)?.id
        let html = await textOf(browser.get(`/newsroom/${id}/remove`))
        assert.match(html, /Odebrat člověka ze soupisky\?/)
        assert.doesNotMatch(html, /Jméno ze stránky redakce/)
      }
    }))

  it('refuses an editor-in-chief who is no administrator', () =>
    withPerson(async (app, store, id) => {
      let browser = app.browser()
      await browser.signInAs('jakub@vednemesicnik.test', 'Jakub Novák')
      let path = `/newsroom/${id}/remove`
      assert.equal((await browser.get(path)).status, 403)
      assert.equal((await browser.post(path, {}, '/newsroom')).status, 303)
      assert.notEqual(await store.find(id), null)
    }))
})
