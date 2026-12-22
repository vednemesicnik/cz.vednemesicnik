import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { withSuggestions } from '../actions/newsroom/suggestion-test-setting.ts'
import { now } from '../domain/time.ts'
import { seedFormer } from '../seed-returns.server.ts'
import { seedArticle, type TestApp } from '../test-app.server.ts'
import { rosterDismissals } from './schema.generated.ts'

const BARBORA = { email: 'barbora.simkova@external.test', name: 'Barbora Šimková' }
const ELSEWHERE = { email: 'bara@external.test', name: 'barbora  SIMKOVA' }

/** The marks an erasure left, `‹address› ‹kind›`. */
async function marksOf(app: TestApp): Promise<string[]> {
  let rows = await app.database.findMany(rosterDismissals, { where: { reason: 'erasure' } })
  return rows.map(({ contribution, email }) => `${email} ${contribution}`)
}

function former(app: TestApp, name: string, emails: string[]): Promise<string> {
  return seedFormer(app, { emails, leftOn: '2026-06-30', name, roleName: null })
}

describe('erasing a person from the roster', () => {
  it('holds back what they sent before, from another address under their name too', () =>
    withSuggestions(async ({ app, issueId, roster, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [BARBORA] })
      await seedArticle(app, issueId, 'Les', { at: now(), authors: [ELSEWHERE] })
      assert.equal(await store.count(now()), 2)
      let person = (await roster.listPeople()).find(({ name }) => name === BARBORA.name)!
      let at = now()
      await roster.remove(person.id, at)
      assert.equal(await store.count(now()), 0)
      assert.deepEqual((await marksOf(app)).toSorted(), [
        'bara@external.test article',
        'bara@external.test artworks',
        'barbora.simkova@external.test article',
        'barbora.simkova@external.test artworks',
      ])
      /* Nobody dismissed anything, and nothing says that somebody was erased. */
      assert.equal((await store.findByEmail(BARBORA.email, now())).kind, 'gone')
      let dismissed = await store.dismiss({ at: now(), email: BARBORA.email, kinds: ['article'] })
      assert.equal(dismissed.kind, 'gone')

      let later = at.add({ seconds: 1 })
      await seedArticle(app, issueId, 'Návrat', { at: later, authors: [BARBORA] })
      let { waiting } = await store.list(later)
      assert.deepEqual(
        waiting.map(({ contributions, formerHolders }) => [
          contributions.map(({ title }) => title),
          formerHolders,
        ]),
        [[['Návrat'], []]],
      )
      assert.equal(await store.count(later), 1)
    }))

  it('stays when an editor takes back a dismissal of what came later', () =>
    withSuggestions(async ({ app, issueId, roster, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [BARBORA] })
      let person = (await roster.listPeople()).find(({ name }) => name === BARBORA.name)!
      let erasedAt = now()
      await roster.remove(person.id, erasedAt)
      let later = erasedAt.add({ seconds: 1 })
      await seedArticle(app, issueId, 'Návrat', { at: later, authors: [BARBORA] })
      let dismissedAt = erasedAt.add({ seconds: 2 })
      await store.dismiss({ at: dismissedAt, email: BARBORA.email, kinds: ['article'] })
      assert.equal(await store.count(dismissedAt), 0)
      assert.equal(await store.restore({ at: dismissedAt, undone: dismissedAt }), true)
      let { waiting } = await store.list(dismissedAt)
      assert.equal(waiting[0]?.contributions.length, 1)
      assert.equal((await marksOf(app)).length, 2)
    }))

  it('marks nothing under a name somebody else on the roster has', () =>
    withSuggestions(async ({ app, issueId, roster, store }) => {
      await seedArticle(app, issueId, 'Les', { at: now(), authors: [ELSEWHERE] })
      let person = (await roster.listPeople()).find(({ name }) => name === BARBORA.name)!
      await former(app, 'Barbora Šimková', ['jina.barbora@external.test'])
      await roster.remove(person.id, now())
      assert.deepEqual(await marksOf(app), [])
      assert.equal(await store.count(now()), 1)
    }))

  it('marks an address of theirs somebody else has, but not one that is only the other’s', () =>
    withSuggestions(async ({ app, issueId, roster, store }) => {
      let shared = 'spolecna@external.test'
      let id = await former(app, 'Petr Dlouhý', [shared, 'nic@external.test'])
      await former(app, 'Jana Malá', [shared, 'jana@external.test'])
      for (let email of [shared, 'jana@external.test']) {
        let authors = [{ email, name: 'Petr Dlouhý' }]
        await seedArticle(app, issueId, `Z ${email}`, { at: now(), authors })
      }
      await roster.remove(id, now())
      assert.deepEqual(await marksOf(app), [`${shared} article`, `${shared} artworks`])
      let { waiting } = await store.list(now())
      assert.deepEqual(
        waiting.map(({ email, name }) => [email, name]),
        [['jana@external.test', 'Jana Malá']],
      )
    }))

  it('reaches those without an address on the roster, and forgets what editors dismissed', () =>
    withSuggestions(async ({ app, issueId, roster, store }) => {
      let jan = { email: 'jan.riha@external.test', name: 'Jan Říha' }
      await seedArticle(app, issueId, 'Zima', { at: now(), authors: [jan] })
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [BARBORA] })
      await store.dismiss({ at: now(), email: BARBORA.email, kinds: ['article'] })
      for (let name of [jan.name, BARBORA.name]) {
        let person = (await roster.listPeople()).find((each) => each.name === name)!
        await roster.remove(person.id, now())
      }
      assert.equal(await store.count(now()), 0)
      assert.equal((await marksOf(app)).length, 4)
      assert.equal(await app.database.count(rosterDismissals), 4)
    }))

  it('keeps what editors dismissed of an address somebody else has too', () =>
    withSuggestions(async ({ app, issueId, roster, store }) => {
      let shared = 'spolecna@external.test'
      let id = await former(app, 'Petr Dlouhý', [shared])
      await former(app, 'Jana Malá', [shared, 'jana@external.test'])
      let authors = [{ email: shared, name: 'Jana Malá' }]
      await seedArticle(app, issueId, 'Město', { at: now(), authors })
      await store.dismiss({ at: now(), email: shared, kinds: ['article'] })
      let erasedAt = now()
      await roster.remove(id, erasedAt)
      let later = erasedAt.add({ seconds: 1 })
      await seedArticle(app, issueId, 'Les', { at: later, authors })
      assert.equal(await store.count(later), 0)
    }))
})
