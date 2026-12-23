import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { readDialogReturn } from '@vednemesicnik/server-kit/fixtures/dialog-return.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { describe, it } from 'remix/test'

import { createRosterStore, type RosterStore } from '../../data/roster.server.ts'
import {
  listedPeople,
  ROSTER_PAGE_SIZE,
  type RosterPerson,
  type RosterState,
} from '../../domain/roster.ts'
import { now, stamp } from '../../domain/time.ts'
import { seedMorePeople, seedRoster } from '../../seed-roster.server.ts'
import { createTestApp, seedAdmin, type TestBrowser } from '../../test-app.server.ts'

const MARIE = { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' }

type Setting = {
  browser: TestBrowser
  /** The people of a state in the list's order. */
  listed: (state?: RosterState, query?: string) => Promise<RosterPerson[]>
  store: RosterStore
}

/** Marie, an administrator, over a roster of so many people in the newsroom and outside it. */
async function withPages(
  { former = 25, newsroom = 42 }: { former?: number; newsroom?: number },
  run: (setting: Setting) => Promise<void>,
): Promise<void> {
  let app = await createTestApp()
  try {
    await seedAdmin(app, MARIE.email)
    await seedRoster(app)
    await seedMorePeople(app, { count: newsroom, isInNewsroom: true })
    await seedMorePeople(app, { count: former, isInNewsroom: false })
    let browser = app.browser()
    await browser.signInAs(MARIE.email, MARIE.name)
    let store = createRosterStore(app.database)
    await run({
      browser,
      listed: async (state = 'newsroom', query = '') =>
        listedPeople(await store.listPeople(), { query, state }),
      store,
    })
  } finally {
    await app.close()
  }
}

function at(people: readonly RosterPerson[], index: number): RosterPerson {
  let person = people[index]
  if (person === undefined) throw new Error(`Nobody stands at ${index}.`)
  return person
}

function namesOf(html: string): string[] {
  let cells = html.matchAll(/<div role="cell"[^>]*><a [^>]*\/edit[^>]*>([^<]+)<\/a>/g)
  return [...cells].map(([, name]) => name ?? '')
}

/** Whom the page puts the focus on, once from the table and once from the phone's rows. */
function focusedOf(html: string): string[] {
  let links = html.matchAll(/<a(?=[^>]*\sautofocus\b)[^>]*>([^<]+)<\/a>/g)
  return [...links].map(([, name]) => name ?? '')
}

function isHeadingFocused(html: string): boolean {
  return /<h1(?=[^>]*\sautofocus\b)/.test(html)
}

/** Whose row in the table has the tint of a change. */
function tintedOf(html: string): string[] {
  let rows = html.matchAll(
    /<div (?=[^>]*data-changed)[^>]*role="row"[^>]*><div role="cell"[^>]*><a [^>]*>([^<]+)</g,
  )
  return [...rows].map(([, name]) => name ?? '')
}

/** Whose row of the phone's list has the tint, reaching past the row's sides. */
function phoneTintedOf(html: string): string[] {
  let rows = html.matchAll(
    /<div (?=[^>]*data-changed)(?=[^>]*data-overhang)(?=[^>]*data-marked-block)[^>]*><div [^>]*><a [^>]*>([^<]+)</g,
  )
  return [...rows].map(([, name]) => name ?? '')
}

function editFields(person: RosterPerson, changes: Record<string, string> = {}): URLSearchParams {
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

/** Sends a change and opens the list it leads to. */
async function follow(
  browser: TestBrowser,
  path: string,
  fields: Record<string, string> | URLSearchParams,
): Promise<{ html: string; location: string }> {
  let answer = await browser.post(path, fields, '/newsroom')
  assert.equal(answer.status, 303)
  let location = answer.headers.get('Location') ?? ''
  return { html: await textOf(browser.get(location)), location }
}

function undoOf(html: string): string {
  let found = /action="([^"]*undo=[^"]*)"/.exec(html)
  if (found === null) throw new Error('The page offers no undo.')
  return (found[1] ?? '').replaceAll('&amp;', '&')
}

describe('the pages of /newsroom', () => {
  it('shows no page numbers up to twenty people', () =>
    withPages({ newsroom: ROSTER_PAGE_SIZE }, async ({ browser }) => {
      let html = await textOf(browser.get('/newsroom'))
      assert.equal(namesOf(html).length, ROSTER_PAGE_SIZE)
      assert.doesNotMatch(html, /[?&;]page=/)
    }))

  it('starts a second page with the twenty-first', () =>
    withPages({ newsroom: ROSTER_PAGE_SIZE + 1 }, async ({ browser, listed }) => {
      let first = await textOf(browser.get('/newsroom'))
      assert.equal(namesOf(first).length, ROSTER_PAGE_SIZE)
      assert.match(first, /href="\/newsroom\?page=2"/)
      let second = await textOf(browser.get('/newsroom?page=2'))
      assert.deepEqual(namesOf(second), [at(await listed(), ROSTER_PAGE_SIZE).name])
      /* The first page has the plain address. */
      assert.doesNotMatch(second, /page=1"/)
    }))

  it('pages the people outside the newsroom and a search the same way', () =>
    withPages({}, async ({ browser }) => {
      assert.equal(namesOf(await textOf(browser.get('/newsroom?state=former&page=2'))).length, 5)
      let found = await textOf(browser.get('/newsroom?q=v-redakci'))
      assert.equal(namesOf(found).length, ROSTER_PAGE_SIZE)
      assert.match(found, /href="\/newsroom\?q=v-redakci(&amp;|&)page=2"/)
    }))

  it('opens the last page for one that is gone and the first for what is no page', () =>
    withPages({}, async ({ browser, listed }) => {
      let people = (await listed()).map(({ name }) => name)
      let gone = await browser.get('/newsroom?page=9')
      assert.equal(gone.status, 200)
      let html = await gone.text()
      assert.deepEqual(namesOf(html), people.slice(40))
      assert.match(html, /\/edit\?page=3"/)
      for (let sent of ['0', '-1', 'dva', '']) {
        let answer = await browser.get(`/newsroom?page=${sent}`)
        assert.equal(answer.status, 200)
        assert.deepEqual(namesOf(await answer.text()), people.slice(0, ROSTER_PAGE_SIZE))
      }
    }))

  it('keeps the page in every dialog and in the way back from it', () =>
    withPages({}, async ({ browser, listed }) => {
      let { id } = at(await listed(), 25)
      for (let path of [
        `/newsroom/${id}/edit?page=2`,
        `/newsroom/${id}/remove?page=2`,
        '/newsroom/new?page=2',
      ]) {
        let html = await textOf(browser.get(path))
        assert.match(html, new RegExp(`action="${path.replaceAll('?', '\\?')}"`))
        assert.match(html, /<a (?=[^>]*data-dialog-cancel)[^>]*href="\/newsroom\?page=2"/)
      }
    }))

  it('has what opened a dialog, and a heading, for the focus once the dialog is closed', () =>
    withPages({}, async ({ browser, listed }) => {
      let { id } = at(await listed(), 25)
      let html = await textOf(browser.get('/newsroom?page=2'))
      /* The name and its row's „⋯“, once in the table and once in the phone's rows. */
      assert.deepEqual(readDialogReturn(html, `/newsroom/${id}/edit?page=2`), {
        hasHeading: true,
        isDrawn: true,
        openers: ['link', 'item of a menu', 'link', 'item of a menu'],
      })
      assert.deepEqual(readDialogReturn(html, `/newsroom/${id}/remove?page=2`).openers, [
        'item of a menu',
        'item of a menu',
      ])
      assert.deepEqual(readDialogReturn(html, '/newsroom/new?page=2').openers, ['link'])
    }))

  it('starts another filter and a new search on the first page', () =>
    withPages({}, async ({ browser }) => {
      let html = await textOf(browser.get('/newsroom?page=2'))
      assert.match(html, /href="\/newsroom\?state=former"/)
      let search = /<form action="\/newsroom"[\s\S]*?<\/form>/.exec(html)?.[0] ?? ''
      assert.match(search, /name="q"/)
      assert.doesNotMatch(search, /page/)
    }))
})

describe('the return to /newsroom after a change', () => {
  it('opens the page an edited person moved to, at them', () =>
    withPages({}, async ({ browser, listed }) => {
      let person = at(await listed(), 0)
      let { html, location } = await follow(
        browser,
        `/newsroom/${person.id}/edit`,
        editFields(person, { name: 'Eva Žáková' }),
      )
      assert.equal(location, '/newsroom?page=3')
      assert.deepEqual(focusedOf(html), ['Eva Žáková', 'Eva Žáková'])
      assert.deepEqual(tintedOf(html), ['Eva Žáková'])
      assert.deepEqual(phoneTintedOf(html), ['Eva Žáková'])
      assert.equal(isHeadingFocused(html), false)
    }))

  it('opens the page of a person just added', () =>
    withPages({}, async ({ browser, store }) => {
      let role = (await store.listRoles())[0]?.id ?? ''
      let fields = { email: '', joinedOn: '', name: 'Eva Žáková', role }
      let { html, location } = await follow(browser, '/newsroom/new', fields)
      assert.equal(location, '/newsroom?page=3')
      assert.deepEqual(focusedOf(html), ['Eva Žáková', 'Eva Žáková'])
      assert.deepEqual(tintedOf(html), ['Eva Žáková'])
    }))

  it('keeps the page and focuses the heading when the added person is not on the list', () =>
    withPages({}, async ({ browser, store }) => {
      let role = (await store.listRoles())[0]?.id ?? ''
      let fields = { email: '', joinedOn: '', name: 'Eva Žáková', role }
      let { html, location } = await follow(browser, '/newsroom/new?state=former&page=2', fields)
      assert.equal(location, '/newsroom?state=former&page=2')
      assert.deepEqual(focusedOf(html), [])
      assert.equal(isHeadingFocused(html), true)
    }))

  it('keeps the page and focuses whoever took the place of a person who left', () =>
    withPages({}, async ({ browser, listed }) => {
      let people = await listed()
      let { html, location } = await follow(
        browser,
        `/newsroom/${at(people, 25).id}/state?page=2`,
        { to: 'former' },
      )
      assert.equal(location, '/newsroom?page=2')
      assert.deepEqual(focusedOf(html), [at(people, 26).name, at(people, 26).name])
      assert.deepEqual(tintedOf(html), [])
    }))

  it('focuses the one who moved over from the next page', () =>
    withPages({}, async ({ browser, listed }) => {
      let people = await listed()
      let { html, location } = await follow(browser, `/newsroom/${at(people, 19).id}/remove`, {})
      assert.equal(location, '/newsroom')
      assert.deepEqual(focusedOf(html), [at(people, 20).name, at(people, 20).name])
    }))

  it('goes to the last page there is when the only person of a page left', () =>
    withPages({ newsroom: 41 }, async ({ browser, listed }) => {
      let people = await listed()
      let { html, location } = await follow(
        browser,
        `/newsroom/${at(people, 40).id}/state?page=3`,
        { to: 'former' },
      )
      assert.equal(location, '/newsroom?page=2')
      assert.deepEqual(focusedOf(html), [at(people, 39).name, at(people, 39).name])
    }))

  it('takes a person back to their row, on whichever page the list is', () =>
    withPages({}, async ({ browser, listed }) => {
      let person = at(await listed(), 25)
      let left = await follow(browser, `/newsroom/${person.id}/state?page=2`, { to: 'former' })
      let undo = undoOf(left.html)
      assert.match(undo, /[?&]page=2(&|$)/)
      let { html, location } = await follow(browser, undo, {})
      assert.equal(location, '/newsroom?page=2')
      assert.deepEqual(focusedOf(html), [person.name, person.name])
      assert.deepEqual(tintedOf(html), [person.name])
    }))

  it('keeps a phone’s row clear of the address Safari floats over the window’s bottom edge', () =>
    withPages({}, async ({ browser }) => {
      let html = await textOf(browser.get('/newsroom'))
      let classes = /<div data-marked-block=""[^>]* class="([^"]+)"/.exec(html)?.[1]
      assert.ok(classes)
      let anyClass = classes.split(' ').join('|')
      assert.match(html, new RegExp(`\\.(?:${anyClass}) \\{[^}]*scroll-margin-bottom: 56px`))
    }))

  it('focuses the next one when the search no longer finds the person', () =>
    withPages({}, async ({ browser, listed }) => {
      let found = await listed('newsroom', 'bartos')
      let person = at(found, 0)
      let { html, location } = await follow(
        browser,
        `/newsroom/${person.id}/edit?q=bartos`,
        editFields(person, { name: 'Eva Žáková' }),
      )
      assert.equal(location, '/newsroom?q=bartos')
      assert.deepEqual(focusedOf(html), [at(found, 1).name, at(found, 1).name])
      assert.deepEqual(tintedOf(html), [])
    }))

  it('focuses the heading when nobody is left on the list', () =>
    withPages({}, async ({ browser, listed }) => {
      let person = at(await listed('newsroom', 'adamova'), 0)
      let { html, location } = await follow(browser, `/newsroom/${person.id}/state?q=adamova`, {
        to: 'former',
      })
      assert.equal(location, '/newsroom?q=adamova')
      assert.deepEqual(namesOf(html), [])
      assert.equal(isHeadingFocused(html), true)
    }))

  it('shows a person whom somebody else changed meanwhile where they stand', () =>
    withPages({}, async ({ browser, listed, store }) => {
      let person = at(await listed(), 25)
      let fields = editFields(person)
      await store.edit({
        at: now(),
        by: MARIE,
        id: person.id,
        person: {
          emails: person.emails,
          joinedOn: null,
          name: person.name,
          roleIds: person.roles.map(({ id }) => id),
        },
        shownAt: person.changedAt,
      })
      let { html, location } = await follow(browser, `/newsroom/${person.id}/edit?page=2`, fields)
      assert.equal(location, '/newsroom?page=2')
      assert.match(html, /Záznam se mezitím změnil\./)
      assert.deepEqual(focusedOf(html), [person.name, person.name])
      assert.deepEqual(tintedOf(html), [person.name])
    }))

  it('keeps the page and focuses the heading when somebody else erased the person', () =>
    withPages({}, async ({ browser, listed, store }) => {
      let person = at(await listed(), 25)
      await store.remove(person.id, now())
      let { html, location } = await follow(browser, `/newsroom/${person.id}/state?page=2`, {
        to: 'former',
      })
      assert.equal(location, '/newsroom?page=2')
      assert.equal(isHeadingFocused(html), true)
    }))

  it('skips nobody when the focused person is marked again and again', () =>
    withPages({}, async ({ browser, listed }) => {
      let people = await listed()
      let start = 24
      let next = at(people, start)
      for (let step = 0; step < 10; step += 1) {
        assert.equal(next.id, at(people, start + step).id)
        let { html, location } = await follow(browser, `/newsroom/${next.id}/state?page=2`, {
          to: 'former',
        })
        assert.equal(location, '/newsroom?page=2')
        let focused = focusedOf(html)[0]
        next = at(
          people,
          people.findIndex(({ name }) => name === focused),
        )
      }
    }))

  it('marks the change once', () =>
    withPages({}, async ({ browser, listed }) => {
      let person = at(await listed(), 25)
      await follow(browser, `/newsroom/${person.id}/edit?page=2`, editFields(person))
      let again = await textOf(browser.get('/newsroom?page=2'))
      assert.deepEqual(focusedOf(again), [])
      assert.deepEqual(tintedOf(again), [])
      assert.equal(isHeadingFocused(again), false)
    }))
})
