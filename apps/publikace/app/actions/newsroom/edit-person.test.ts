import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { describe, it } from 'remix/test'

import { createRosterStore, type RosterStore } from '../../data/roster.server.ts'
import { now, stamp } from '../../domain/time.ts'
import type { RosterPerson } from '../../domain/roster.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { seedRoster } from '../../seed-roster.server.ts'
import { createTestApp, type TestBrowser } from '../../test-app.server.ts'

const JAKUB = { email: 'jakub@vednemesicnik.test', name: 'Jakub Novák' }

/** An editor-in-chief who is no administrator, with a seeded person to edit. */
async function withPerson(
  run: (browser: TestBrowser, store: RosterStore, person: RosterPerson) => Promise<void>,
  name = 'Barbora Šimková',
): Promise<void> {
  let app = await createTestApp()
  try {
    await seedRoster(app)
    let browser = app.browser()
    await browser.signInAs(JAKUB.email, JAKUB.name)
    let store = createRosterStore(app.database)
    let person = (await store.listPeople()).find((each) => each.name === name)
    if (person === undefined) throw new Error('The person was not seeded.')
    await run(browser, store, person)
  } finally {
    await app.close()
  }
}

function fieldsOf(person: RosterPerson, changes: Record<string, string> = {}): URLSearchParams {
  let fields = new URLSearchParams({
    joinedOn: person.joinedOn?.toString() ?? '',
    name: person.name,
    shownAt: stamp(person.changedAt),
    ...changes,
  })
  for (let role of person.roles) fields.append('role', role.id)
  for (let email of person.emails) fields.append('email', email)
  return fields
}

describe('/newsroom/:id/edit', () => {
  it('shows the record with its state and last change', () =>
    withPerson(async (browser, _store, person) => {
      let html = await textOf(browser.get(`/newsroom/${person.id}/edit`))
      assert.match(html, /value="Barbora Šimková"/)
      assert.match(html, /value="barbora\.simkova@external\.test"/)
      assert.match(html, /value="2024-02-12"/)
      assert.match(html, /Poslední změna 18\. 11\. 2026 · Marie Horáková/)
    }))

  it('saves the change under who made it, and goes back to the list as it was', () =>
    withPerson(async (browser, store, person) => {
      let path = `/newsroom/${person.id}/edit?state=former&q=barbora`
      let fields = fieldsOf(person, { joinedOn: '', name: 'Barbora Nová' })
      let answer = await browser.post(path, fields, path)
      assert.equal(answer.status, 303)
      assert.equal(answer.headers.get('Location'), '/newsroom?state=former&q=barbora')

      let saved = await store.find(person.id)
      assert.equal(saved?.name, 'Barbora Nová')
      assert.equal(saved?.joinedOn, null)
      assert.equal(saved?.isInNewsroom, false)
      assert.deepEqual(saved?.changedBy, JAKUB)
      let list = await textOf(browser.get('/newsroom?state=former'))
      assert.match(list, /Uloženo\./)
      assert.doesNotMatch(list, /Jméno se na webu zobrazí/)
    }))

  it('says that the first role puts a person in the newsroom on the web', () =>
    withPerson(async (browser, store, person) => {
      let path = `/newsroom/${person.id}/edit`
      assert.match(await textOf(browser.get(path)), /Bez role se jméno na webu nezveřejňuje\./)

      let fields = fieldsOf(person)
      fields.append('role', (await store.listRoles())[0]?.id ?? '')
      assert.equal((await browser.post(path, fields, path)).status, 303)
      assert.match(
        await textOf(browser.get('/newsroom')),
        /Uloženo\. Jméno se na webu zobrazí do hodiny\./,
      )
    }, 'Klára Dvořáková'))

  it('says that a chosen role was removed meanwhile, on every step of the form', () =>
    withPerson(async (browser, store, person) => {
      let path = `/newsroom/${person.id}/edit`
      for (let [intent, status] of [
        ['', 400],
        ['add-email', 200],
      ] as const) {
        let fields = fieldsOf(person, { intent, name: 'Barbora Nová' })
        fields.append('role', newRowId())
        let answer = await browser.post(path, fields, path)
        assert.equal(answer.status, status)
        assert.match(await textOf(answer), /Vybraná role už v seznamu není\./)
      }
      assert.equal((await store.find(person.id))?.name, 'Barbora Šimková')
    }))

  it('writes nothing over what somebody changed meanwhile', () =>
    withPerson(async (browser, store, person) => {
      let path = `/newsroom/${person.id}/edit`
      await store.setState({
        at: now(),
        by: { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' },
        id: person.id,
        isInNewsroom: true,
        today: Temporal.PlainDate.from('2026-12-21'),
      })
      let answer = await browser.post(path, fieldsOf(person, { name: '' }), path)
      assert.equal(answer.status, 303)
      assert.equal((await store.find(person.id))?.name, 'Barbora Šimková')
      assert.match(
        await textOf(browser.get('/newsroom')),
        /Záznam se mezitím změnil\. Vaše změny se neuložily\./,
      )
    }))

  it('says that the person is gone, and of a save that nothing was saved', () =>
    withPerson(async (browser, store, person) => {
      let path = `/newsroom/${person.id}/edit`
      await store.remove(person.id, now())
      assert.equal((await browser.get(path)).status, 303)
      let opened = await textOf(browser.get('/newsroom'))
      assert.match(opened, /Záznam už v soupisce není\./)
      assert.doesNotMatch(opened, /Vaše změny se neuložily/)

      assert.equal((await browser.post(path, fieldsOf(person), '/newsroom')).status, 303)
      assert.match(await textOf(browser.get('/newsroom')), /není\. Vaše změny se neuložily\./)
    }))

  it('refuses the address of somebody else on the roster and leads to them', () =>
    withPerson(async (browser, _store, person) => {
      let path = `/newsroom/${person.id}/edit`
      let fields = fieldsOf(person)
      fields.set('email', 'eva.adamova@vednemesicnik.test')
      let answer = await browser.post(path, fields, path)
      assert.equal(answer.status, 400)
      let html = (await textOf(answer)).replaceAll('\u00a0', ' ')
      assert.match(html, /Adresu už má v soupisce <a [^>]*href="\/newsroom\?q=Eva\+Adamov%C3%A1"/)
      assert.match(html, /\(v redakci\)\. Opravte ji tady/)
    }))

  it('answers 404 to an address that is no ID', () =>
    withPerson(async (browser) => {
      assert.equal((await browser.get('/newsroom/nobody/edit')).status, 404)
    }))
})
