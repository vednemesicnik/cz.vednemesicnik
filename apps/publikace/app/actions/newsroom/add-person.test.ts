import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createRosterStore, type RosterStore } from '../../data/roster.server.ts'
import { today } from '../../domain/roster-list.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { seedRoster } from '../../seed-roster.server.ts'
import { createTestApp, type TestBrowser } from '../../test-app.server.ts'

const JAKUB = 'jakub@vednemesicnik.test'
const FORM = '/newsroom/new'

/** An editor-in-chief who is no administrator, over the seeded roster. */
async function withEditor(
  run: (browser: TestBrowser, store: RosterStore) => Promise<void>,
): Promise<void> {
  let app = await createTestApp()
  try {
    await seedRoster(app)
    let browser = app.browser()
    await browser.signInAs(JAKUB, 'Jakub Novák')
    await run(browser, createRosterStore(app.database))
  } finally {
    await app.close()
  }
}

async function fieldsOf(
  store: RosterStore,
  {
    emails = [],
    joinedOn = '',
    name,
    roles,
  }: {
    emails?: string[]
    joinedOn?: string
    name: string
    roles: string[]
  },
): Promise<URLSearchParams> {
  let fields = new URLSearchParams({ joinedOn, name })
  for (let role of await store.listRoles()) {
    if (roles.includes(role.name)) fields.append('role', role.id)
  }
  for (let email of emails) fields.append('email', email)
  return fields
}

/** The value of the input the page puts focus into, `null` when it is none. */
function focusedValue(html: string): string | null {
  let input = (html.match(/<input[^>]*>/g) ?? []).find((each) => /\sautofocus\b/.test(each))
  return input === undefined ? null : (/\svalue="([^"]*)"/.exec(input)?.[1] ?? '')
}

describe('/newsroom/new', () => {
  it('adds a person to the newsroom and marks their row on the list', () =>
    withEditor(async (browser, store) => {
      let fields = await fieldsOf(store, {
        emails: ['Alena@External.test', ''],
        joinedOn: '2026-10-01',
        name: '  Alena   Bílá ',
        roles: ['Grafička/grafik', 'Fotografka/fotograf'],
      })
      let answer = await browser.post(FORM, fields, FORM)
      assert.equal(answer.status, 303)
      assert.equal(answer.headers.get('Location'), '/newsroom')

      let person = (await store.listPeople()).find((each) => each.name === 'Alena Bílá')
      assert.deepEqual(person?.emails, ['alena@external.test'])
      assert.equal(person?.isInNewsroom, true)
      assert.equal(person?.joinedOn?.toString(), '2026-10-01')
      assert.deepEqual(
        person?.roles.map((role) => role.name),
        ['Grafička/grafik', 'Fotografka/fotograf'],
      )
      assert.deepEqual(person?.changedBy, { email: JAKUB, name: 'Jakub Novák' })

      assert.match(
        await textOf(browser.get('/newsroom')),
        /Alena Bílá je v soupisce\. Jméno se na webu zobrazí do hodiny\./,
      )
      assert.doesNotMatch(await textOf(browser.get('/newsroom')), /je v soupisce\./)
    }))

  it('saves a pasted name without its invisible character, so the search finds the person', () =>
    withEditor(async (browser, store) => {
      let fields = await fieldsOf(store, { name: 'Alena Bí\u200blá', roles: ['Grafička/grafik'] })
      assert.equal((await browser.post(FORM, fields, FORM)).status, 303)
      assert.ok((await store.listPeople()).some(({ name }) => name === 'Alena Bílá'))

      let query = new URLSearchParams({ q: 'bí\u200blá' })
      let html = await textOf(browser.get(`/newsroom?${query}`))
      assert.match(html, />Alena Bílá</)
      assert.match(html, /value="bílá"/)
    }))

  it('opens with today and keeps the search it was opened over', () =>
    withEditor(async (browser) => {
      let html = await textOf(browser.get(`${FORM}?state=former&q=holub`))
      assert.match(html, new RegExp(`value="${today()}"`))
      assert.match(html, /href="\/newsroom\?state=former(&amp;|&)q=holub"/)
    }))

  it('says what is wrong with each field and keeps what was typed', () =>
    withEditor(async (browser, store) => {
      let fields = await fieldsOf(store, {
        emails: ['alena.external.test', 'a@external.test', 'A@external.test'],
        joinedOn: today().add({ days: 1 }).toString(),
        name: '',
        roles: [],
      })
      let answer = await browser.post(FORM, fields, FORM)
      assert.equal(answer.status, 400)
      let html = await textOf(answer)
      assert.match(html, /Vyplňte jméno\./)
      assert.match(html, /Vyberte aspoň jednu roli\./)
      assert.match(html, /Tuhle už máte v poli E-mail 2\./)
      assert.match(html, /Zadejte dnešní nebo dřívější datum\./)
      assert.match(html, /value="alena\.external\.test"/)
      assert.equal((await store.listPeople()).length, 11)
    }))

  it('refuses the address of somebody the roster has, and leads to where they are', () =>
    withEditor(async (browser, store) => {
      let fields = await fieldsOf(store, {
        emails: ['barbora.simkova@external.test'],
        name: 'Bára Dvořáková',
        roles: ['Redaktorka/redaktor'],
      })
      let answer = await browser.post(FORM, fields, FORM)
      assert.equal(answer.status, 400)
      let html = (await textOf(answer)).replaceAll('\u00a0', ' ')
      assert.match(html, /soupisce <a [^>]*href="\/newsroom\?state=former(&amp;|&)q=Barbora/)
      assert.match(html, /\(mimo redakci\)\. Pokud se člověk vrací/)
      assert.equal((await store.listPeople()).length, 11)
    }))

  it('takes no role the roster does not have', () =>
    withEditor(async (browser, store) => {
      let fields = new URLSearchParams({ joinedOn: '', name: 'Alena Bílá', role: 'nothing' })
      let answer = await browser.post(FORM, fields, FORM)
      assert.equal(answer.status, 400)
      let html = await textOf(answer)
      assert.match(html, /Zkontrolujte výběr rolí\. Vybraná role už v seznamu není\./)
      assert.doesNotMatch(html, /Vyberte aspoň jednu roli\./)
      assert.equal((await store.listPeople()).length, 11)
    }))

  it('adds and removes an address field without the runtime, saving nothing', () =>
    withEditor(async (browser, store) => {
      let more = new URLSearchParams({ email: 'a@external.test', intent: 'add-email', name: 'Al' })
      let answer = await browser.post(FORM, more, FORM)
      assert.equal(answer.status, 200)
      let html = await textOf(answer)
      assert.match(html, /E-mail 2/)
      assert.doesNotMatch(html, /Vyberte aspoň/)
      assert.equal(focusedValue(html), '')

      let fewer = new URLSearchParams([
        ['email', 'a@external.test'],
        ['email', 'b@external.test'],
        ['intent', 'remove-email-1'],
      ])
      html = await textOf(browser.post(FORM, fewer, FORM))
      assert.doesNotMatch(html, /value="a@external\.test"/)
      assert.equal(focusedValue(html), 'b@external.test')
      assert.equal((await store.listPeople()).length, 11)
    }))
})
