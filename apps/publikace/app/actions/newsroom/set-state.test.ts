import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createRosterStore, type RosterStore } from '../../data/roster.server.ts'
import { today } from '../../domain/roster-list.ts'
import { now } from '../../domain/time.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { seedRoster } from '../../seed-roster.server.ts'
import { createTestApp, type TestBrowser } from '../../test-app.server.ts'

const MARIE = { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' }

async function withPerson(
  name: string,
  run: (browser: TestBrowser, store: RosterStore, id: string) => Promise<void>,
): Promise<void> {
  let app = await createTestApp()
  try {
    await seedRoster(app)
    let browser = app.browser()
    await browser.signInAs('jakub@vednemesicnik.test', 'Jakub Novák')
    let store = createRosterStore(app.database)
    let person = (await store.listPeople()).find((each) => each.name === name)
    if (person === undefined) throw new Error('The person was not seeded.')
    await run(browser, store, person.id)
  } finally {
    await app.close()
  }
}

/** The address the toast's _Vrátit_ posts to. */
function undoOf(html: string): string {
  let found = /action="([^"]*undo=[^"]*)"/.exec(html)
  if (found === null) throw new Error('The page offers no undo.')
  return (found[1] ?? '').replaceAll('&amp;', '&')
}

describe('POST /newsroom/:id/state', () => {
  it('marks a person as outside the newsroom since today and takes it back', () =>
    withPerson('Eva Adamová', async (browser, store, id) => {
      let answer = await browser.post(`/newsroom/${id}/state`, { to: 'former' }, '/newsroom')
      assert.equal(answer.status, 303)
      let left = await store.find(id)
      assert.equal(left?.isInNewsroom, false)
      assert.equal(left?.leftOn?.toString(), today().toString())

      let html = await textOf(browser.get('/newsroom'))
      assert.match(html, /Eva Adamová je mimo redakci\. Jméno z webu zmizí do hodiny\./)
      await browser.post(undoOf(html), {}, '/newsroom')
      let back = await store.find(id)
      assert.equal(back?.isInNewsroom, true)
      assert.equal(back?.leftOn, null)
    }))

  it('gives back the day a person had left on', () =>
    withPerson('Barbora Šimková', async (browser, store, id) => {
      await browser.post(`/newsroom/${id}/state?state=former`, { to: 'newsroom' }, '/newsroom')
      assert.equal((await store.find(id))?.leftOn, null)
      let html = await textOf(browser.get('/newsroom?state=former'))
      assert.match(html, /Barbora Šimková je v redakci\./)
      let answer = await browser.post(undoOf(html), {}, '/newsroom')
      assert.equal(answer.headers.get('Location'), '/newsroom?state=former')
      assert.equal((await store.find(id))?.leftOn?.toString(), '2026-06-30')
    }))

  it('takes back only its own change', () =>
    withPerson('Eva Adamová', async (browser, store, id) => {
      await browser.post(`/newsroom/${id}/state`, { to: 'former' }, '/newsroom')
      let undo = undoOf(await textOf(browser.get('/newsroom')))
      let change = { at: now().add({ seconds: 1 }), by: MARIE, id, today: today() }
      await store.setState({ ...change, isInNewsroom: true })
      await store.setState({ ...change, at: change.at.add({ seconds: 1 }), isInNewsroom: false })

      await browser.post(undo, {}, '/newsroom')
      assert.equal((await store.find(id))?.isInNewsroom, false)
      assert.match(await textOf(browser.get('/newsroom')), /Záznam se mezitím změnil\./)
    }))

  it('offers no undo of what somebody else did first', () =>
    withPerson('Barbora Šimková', async (browser, store, id) => {
      let before = await store.find(id)
      await browser.post(`/newsroom/${id}/state`, { to: 'former' }, '/newsroom')
      let html = await textOf(browser.get('/newsroom'))
      assert.match(html, /Barbora Šimková je mimo redakci\./)
      assert.doesNotMatch(html, /undo=/)
      assert.deepEqual(await store.find(id), before)
    }))

  it('answers 404 to a state there is not', () =>
    withPerson('Eva Adamová', async (browser, store, id) => {
      let answer = await browser.post(`/newsroom/${id}/state`, { to: 'gone' }, '/newsroom')
      assert.equal(answer.status, 404)
      assert.equal((await store.find(id))?.isInNewsroom, true)
    }))
})
