import type { Database } from 'remix/data-table'

import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { describe, it } from 'remix/test'

import type { Suggestion } from '../domain/suggestions.ts'
import { now } from '../domain/time.ts'
import { seedRoster } from '../seed-roster.server.ts'
import { seedGroup, seedSuggestions } from '../seed-suggestions.server.ts'
import {
  createTestApp,
  seedArticle,
  seedBatch,
  seedIssue,
  type TestApp,
} from '../test-app.server.ts'
import { createArticleStore } from './articles.server.ts'
import { createArtworkStore } from './artworks.server.ts'
import { createRosterStore } from './roster.server.ts'
import { rosterDismissals, rosterPeople, rosterRoles } from './schema.generated.ts'
import { createSuggestionStore, type SuggestionStore } from './suggestions.server.ts'

const MARIE = { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' }
const JAKUB = { email: 'jakub@vednemesicnik.test', name: 'Jakub Novák' }
const ANNA = { email: 'Anna.Vesela@external.test', name: 'Anna Veselá' }
const ANNAS_EMAIL = 'anna.vesela@external.test'

type Setting = {
  app: TestApp
  database: Database
  issueId: string
  store: SuggestionStore
}

async function withSuggestions(run: (setting: Setting) => Promise<void>): Promise<void> {
  let app = await createTestApp()
  try {
    await seedRoster(app)
    let issueId = await seedIssue(app)
    let store = createSuggestionStore(app.database)
    await run({ app, database: app.database, issueId, store })
  } finally {
    await app.close()
  }
}

function writer(rest: Partial<{ emails: string[]; name: string; roleIds: string[] }> = {}) {
  return { emails: [ANNAS_EMAIL], joinedOn: null, name: ANNA.name, roleIds: [], ...rest }
}

function waitingNames({ waiting }: { waiting: Suggestion[] }): string[] {
  return waiting.map(({ name }) => name)
}

describe('the proposals for the roster', () => {
  it('come from the articles and the batches that stand, of an article and of a group', () =>
    withSuggestions(async ({ app, database, issueId, store }) => {
      let article = await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let options = { at: now(), count: 3, provider: ANNA, signatures: ['Ema', 'Ota', 'Ema'] }
      await seedBatch(app, article, issueId, options)
      let discarded = await seedBatch(app, article, issueId, {
        at: now(),
        provider: { email: 'zahozena@external.test', name: 'Jana Malá' },
      })
      await createArtworkStore(database).discardBatch(discarded.id, now())
      await seedBatch(app, await seedGroup(app, issueId, 'Mapa obce'), issueId, {
        at: now(),
        provider: ANNA,
      })
      let removed = await seedArticle(app, issueId, 'Odebraný', {
        at: now(),
        authors: [{ email: 'odebrany@external.test', name: 'Petr Dlouhý' }],
      })
      await createArticleStore(database).markRemoved(removed.articleId, now())

      let { waiting } = await store.list(now())
      assert.deepEqual(waitingNames({ waiting }), ['Anna Veselá'])
      let contributions = waiting[0]?.contributions ?? []
      assert.deepEqual(contributions.map(({ title }) => title).toSorted(), [
        'Mapa obce',
        'Město',
        'Město',
      ])
      let signed = contributions.find((one) => one.kind === 'artworks' && one.count === 3)
      assert.deepEqual(signed?.kind === 'artworks' ? signed.signatures : null, ['Ema', 'Ota'])
      assert.equal(await store.count(now()), 1)
    }))

  it('are counted as they are listed', () =>
    withSuggestions(async ({ app, issueId, store }) => {
      await seedSuggestions(app, issueId)
      let { waiting } = await store.list(now())
      assert.equal(await store.count(now()), waiting.length)
      let { email, kinds } = waiting.find((one) => one.kinds.length === 1)!
      await store.dismiss({ at: now(), email, kinds })
      let left = (await store.list(now())).waiting.length
      assert.equal(left, waiting.length - 1)
      assert.equal(await store.count(now()), left)
    }))

  it('go after twelve months, and are none while there is no role', () =>
    withSuggestions(async ({ app, database, issueId, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let later = now().toZonedDateTimeISO('UTC').add({ months: 12, days: 1 }).toInstant()
      assert.equal(await store.count(later), 0)
      assert.equal(await store.count(now()), 1)
      await database.query(rosterPeople).delete()
      await database.query(rosterRoles).delete()
      assert.equal(await store.count(now()), 0)
    }))
})

describe('confirming a proposal', () => {
  it('adds the person to the newsroom once, with the address of the proposal', () =>
    withSuggestions(async ({ app, database, issueId, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let confirm = (by: typeof MARIE) =>
        store.confirm({
          at: now(),
          by,
          email: ANNAS_EMAIL,
          person: writer({ emails: ['jina@external.test'] }),
        })
      let outcomes = await Promise.all([confirm(MARIE), confirm(JAKUB)])
      assert.deepEqual(
        outcomes.map(({ kind }) => kind),
        ['added', 'taken'],
      )
      let people = (await createRosterStore(database).listPeople()).filter(
        ({ name }) => name === ANNA.name,
      )
      assert.equal(people.length, 1)
      assert.equal(people[0]?.isInNewsroom, true)
      assert.deepEqual(people[0]?.emails, [ANNAS_EMAIL, 'jina@external.test'])
      assert.equal(await store.count(now()), 0)
    }))

  it('adds nobody under a role removed meanwhile, and keeps the proposal', () =>
    withSuggestions(async ({ app, database, issueId, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let outcome = await store.confirm({
        at: now(),
        by: MARIE,
        email: ANNAS_EMAIL,
        person: writer({ roleIds: [newRowId()] }),
      })
      assert.equal(outcome.kind, 'role-gone')
      assert.equal((await createRosterStore(database).listPeople()).length, 11)
      assert.equal(await store.count(now()), 1)
    }))
})

describe('an address somebody on the roster has', () => {
  it('gets to nobody else, neither as the proposal’s own nor typed beside it', () =>
    withSuggestions(async ({ app, database, issueId, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let emails = ['eva.adamova@vednemesicnik.test', 'alzbeta.cerna@external.test']
      let input = { at: now(), by: MARIE, email: ANNAS_EMAIL }
      assert.deepEqual(await store.confirm({ ...input, person: writer({ emails }) }), {
        kind: 'email-taken',
        taken: [
          { email: emails[0], isInNewsroom: true, name: 'Eva Adamová' },
          { email: emails[1], isInNewsroom: false, name: 'Alžběta Černá' },
        ],
      })
      assert.equal((await createRosterStore(database).listPeople()).length, 11)
      assert.equal(await store.count(now()), 1)
    }))
})

describe('assigning the address', () => {
  it('adds it to the person alone, and takes back only its own step', () =>
    withSuggestions(async ({ app, database, issueId, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let roster = createRosterStore(database)
      let before = (await roster.listPeople()).find(({ name }) => name === 'Barbora Šimková')!
      let at = now()
      let input = { by: MARIE, email: ANNAS_EMAIL, personId: before.id }
      assert.deepEqual(await store.assign({ ...input, at }), {
        isInNewsroom: false,
        isReturn: true,
        kind: 'assigned',
        name: 'Barbora Šimková',
      })
      let assigned = await roster.find(before.id)
      assert.deepEqual(assigned?.emails, [...before.emails, ANNAS_EMAIL])
      assert.equal(assigned?.isInNewsroom, false)
      assert.deepEqual(assigned?.roles, before.roles)
      assert.equal((await store.assign({ ...input, at: now() })).kind, 'taken')

      let undo = { at: at.add({ seconds: 5 }), by: JAKUB, personId: before.id }
      let other = await store.unassign({ ...undo, undone: at.subtract({ seconds: 1 }) })
      assert.equal(other, 'changed-meanwhile')
      assert.equal(await store.unassign({ ...undo, undone: at }), 'restored')
      assert.deepEqual((await roster.find(before.id))?.emails, before.emails)
      assert.equal(await store.count(now()), 1)
    }))

  it('answers that the person is gone', () =>
    withSuggestions(async ({ app, issueId, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let personId = 'cgone00000000000000000000'
      let outcome = await store.assign({
        at: now(),
        by: MARIE,
        email: ANNAS_EMAIL,
        personId,
      })
      assert.equal(outcome.kind, 'person-gone')
      let undone = await store.unassign({ at: now(), by: MARIE, personId, undone: now() })
      assert.equal(undone, 'gone')
    }))
})

describe('dismissing a proposal', () => {
  it('holds for what the editor saw and for twelve months', () =>
    withSuggestions(async ({ app, database, issueId, store }) => {
      let article = await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let at = now()
      let dismiss = { at, email: ANNAS_EMAIL, kinds: ['article'] as const }
      assert.equal((await store.dismiss(dismiss)).kind, 'dismissed')
      assert.equal((await store.dismiss(dismiss)).kind, 'already')
      await seedArticle(app, issueId, 'Druhý článek', { at: now(), authors: [ANNA] })
      assert.equal(await store.count(now()), 0)
      assert.equal(await database.count(rosterDismissals), 1)

      await seedBatch(app, article, issueId, { at: now(), provider: ANNA })
      let { waiting } = await store.list(now())
      assert.deepEqual(waiting[0]?.kinds, ['artworks'])

      let stamped = at.toZonedDateTimeISO('UTC')
      assert.equal(await store.sweep(stamped.add({ months: 11 }).toInstant()), 0)
      assert.equal(await store.sweep(stamped.add({ months: 12, days: 1 }).toInstant()), 1)
      assert.equal(await database.count(rosterDismissals), 0)
    }))

  it('keeps the card for one load and comes back whole', () =>
    withSuggestions(async ({ app, issueId, store }) => {
      let { articleId } = await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let { waiting } = await store.list(now())
      let id = waiting[0]!.id
      assert.ok(id.startsWith(`${articleId}-`))
      let at = now()
      await store.dismiss({ at, email: ANNAS_EMAIL, kinds: ['article'] })
      let list = await store.list(now(), { at, id })
      assert.equal(list.settled?.name, 'Anna Veselá')
      assert.deepEqual(list.waiting, [])
      assert.equal((await store.find(id, now())).kind, 'dismissed')

      assert.equal(await store.restore({ at: now(), undone: at }), true)
      assert.equal((await store.find(id, now())).kind, 'waiting')
      assert.equal((await store.list(now(), { at, id })).settled, null)
      assert.equal(await store.restore({ at: now(), undone: at }), false)
    }))

  it('comes back after the article that named it was removed', () =>
    withSuggestions(async ({ app, database, issueId, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let { articleId } = await seedArticle(app, issueId, 'Novější', { at: now(), authors: [ANNA] })
      let at = now()
      await store.dismiss({ at, email: ANNAS_EMAIL, kinds: ['article'] })
      await createArticleStore(database).markRemoved(articleId, now())
      assert.equal(await store.restore({ at: now(), undone: at }), true)
      assert.equal(await store.count(now()), 1)
    }))

  it('answers whose the address became meanwhile', () =>
    withSuggestions(async ({ app, issueId, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      await store.confirm({
        at: now(),
        by: MARIE,
        email: ANNAS_EMAIL,
        person: writer(),
      })
      assert.deepEqual(await store.dismiss({ at: now(), email: ANNAS_EMAIL, kinds: ['article'] }), {
        kind: 'taken',
        name: 'Anna Veselá',
      })
      let unknown = { at: now(), email: 'nikdo@external.test', kinds: ['article'] as const }
      assert.equal((await store.dismiss(unknown)).kind, 'gone')
    }))
})
