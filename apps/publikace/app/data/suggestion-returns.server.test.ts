import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { withSuggestions } from '../actions/newsroom/suggestion-test-setting.ts'
import { today } from '../domain/roster-list.ts'
import { now, stamp } from '../domain/time.ts'
import { seedFormer, seedReturns } from '../seed-returns.server.ts'
import { seedSuggestions } from '../seed-suggestions.server.ts'
import { seedArticle } from '../test-app.server.ts'
import type { RosterStore } from './roster.server.ts'
import { articles } from './schema.generated.ts'

const MARIE = { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' }
const ALZBETA = { email: 'alzbeta.cerna@external.test', name: 'Alžběta Černá' }
const LUCIE = { email: 'lucie.benesova@external.test', name: 'Lucie Benešová' }

async function personOf(roster: RosterStore, name: string) {
  let person = (await roster.listPeople()).find((each) => each.name === name)
  if (person === undefined) throw new Error(`Nobody is called ${name}.`)
  return person
}

describe('somebody outside the newsroom who sends something again', () => {
  it('is proposed to return, and counted, only for what came after they left', () =>
    withSuggestions(async ({ app, issueId, store }) => {
      let before = Temporal.Instant.from('2026-06-30T10:00:00Z')
      await seedArticle(app, issueId, 'Před odchodem', { at: before, authors: [ALZBETA] })
      assert.equal(await store.count(now()), 0)
      await seedArticle(app, issueId, 'Po odchodu', { at: now(), authors: [ALZBETA] })
      let { waiting } = await store.list(now())
      assert.equal(waiting.length, 1)
      assert.equal(waiting[0]?.returning?.name, ALZBETA.name)
      assert.deepEqual(
        waiting[0]?.contributions.map(({ title }) => title),
        ['Po odchodu'],
      )
      assert.equal(await store.count(now()), 1)
    }))

  it('is counted as the cards are, step after step', () =>
    withSuggestions(async ({ app, issueId, roster, store }) => {
      let isCounted = async (cards: number) => {
        assert.equal((await store.list(now())).waiting.length, cards)
        assert.equal(await store.count(now()), cards)
      }
      await seedSuggestions(app, issueId)
      await seedReturns(app, issueId)
      await isCounted(9)
      await store.dismiss({ at: now(), email: ALZBETA.email, kinds: ['article'] })
      await isCounted(8)
      let lucie = await personOf(roster, 'Lucie Benešová')
      let input = { by: MARIE, email: LUCIE.email, personId: lucie.id, today: today() }
      await store.returnPerson({ ...input, at: now() })
      await isCounted(7)
      await roster.remove((await personOf(roster, 'Barbora Šimková')).id, now())
      /* Her own address and the other one under her name. */
      await isCounted(5)
    }))

  it('comes back once with their roles, whoever was first', () =>
    withSuggestions(async ({ app, issueId, roster, store }) => {
      await seedArticle(app, issueId, 'Po odchodu', { at: now(), authors: [ALZBETA] })
      let before = await personOf(roster, ALZBETA.name)
      let input = { by: MARIE, email: ALZBETA.email, personId: before.id, today: today() }
      let outcomes = await Promise.all([
        store.returnPerson({ ...input, at: now() }),
        store.returnPerson({ ...input, at: now() }),
      ])
      assert.deepEqual(outcomes, [
        {
          formerLeftOn: Temporal.PlainDate.from('2026-06-30'),
          hasRoles: true,
          kind: 'changed',
          name: ALZBETA.name,
        },
        { hasRoles: true, kind: 'already', name: ALZBETA.name },
      ])
      let after = await personOf(roster, ALZBETA.name)
      assert.equal(after.isInNewsroom, true)
      assert.equal(after.leftOn, null)
      assert.deepEqual(after.cameOn, today())
      assert.deepEqual(after.roles, before.roles)
      assert.deepEqual(after.joinedOn, before.joinedOn)
      assert.equal(await store.count(now()), 0)
    }))

  it('stays outside when the proposal went meanwhile', () =>
    withSuggestions(async ({ app, issueId, roster, store }) => {
      await seedReturns(app, issueId)
      let alzbeta = await personOf(roster, ALZBETA.name)
      let lucie = await personOf(roster, 'Lucie Benešová')
      let bring = (email: string, personId: string) =>
        store.returnPerson({ at: now(), by: MARIE, email, personId, today: today() })

      assert.equal((await bring(LUCIE.email, alzbeta.id)).kind, 'changed-meanwhile')
      assert.equal((await bring(ALZBETA.email, 'cgone00000000000000000000')).kind, 'person-gone')
      await store.dismiss({ at: now(), email: ALZBETA.email, kinds: ['article'] })
      assert.equal((await bring(ALZBETA.email, alzbeta.id)).kind, 'dismissed')

      assert.equal((await roster.find(alzbeta.id))?.isInNewsroom, false)
      assert.equal((await roster.find(lucie.id))?.isInNewsroom, false)
    }))

  it('is no proposal, not somebody else’s address, once what they sent is removed', () =>
    withSuggestions(async ({ app, issueId, roster, store }) => {
      let { articleId } = await seedArticle(app, issueId, 'Po odchodu', {
        at: now(),
        authors: [ALZBETA],
      })
      let { id: personId } = await personOf(roster, ALZBETA.name)
      await app.database.update(articles, articleId, { removed_at: stamp(now()) })
      let input = { at: now(), by: MARIE, email: ALZBETA.email }
      let gone = { kind: 'gone' }
      assert.deepEqual(await store.returnPerson({ ...input, personId, today: today() }), gone)
      let person = { emails: [ALZBETA.email], joinedOn: null, name: 'Jana Černá', roleIds: [] }
      let taken = { kind: 'taken', name: ALZBETA.name }
      assert.deepEqual(await store.confirm({ ...input, person }), taken)
    }))

  it('holds a dismissal for the same kind of contribution, and its undo brings the card back', () =>
    withSuggestions(async ({ app, issueId, store }) => {
      await seedArticle(app, issueId, 'První', { at: now(), authors: [ALZBETA] })
      let at = now()
      await store.dismiss({ at, email: ALZBETA.email, kinds: ['article'] })
      await seedArticle(app, issueId, 'Druhý', { at: now(), authors: [ALZBETA] })
      assert.equal(await store.count(now()), 0)
      assert.equal(await store.restore({ at: now(), undone: at }), true)
      assert.equal(await store.count(now()), 1)
    }))
})

describe('an address with somebody outside the newsroom', () => {
  it('goes neither to them again nor to anybody else, new or on the roster', () =>
    withSuggestions(async ({ app, issueId, roster, store }) => {
      await seedArticle(app, issueId, 'Po odchodu', { at: now(), authors: [ALZBETA] })
      let people = await roster.listPeople()
      let taken = { kind: 'taken', name: ALZBETA.name }
      let input = { at: now(), by: MARIE, email: ALZBETA.email }
      for (let name of [ALZBETA.name, 'Eva Adamová']) {
        let { id: personId } = await personOf(roster, name)
        assert.deepEqual(await store.assign({ ...input, personId }), taken)
      }
      let person = { emails: [ALZBETA.email], joinedOn: null, name: 'Jana Černá', roleIds: [] }
      assert.deepEqual(await store.confirm({ ...input, person }), taken)
      assert.deepEqual(await roster.listPeople(), people)
      assert.equal(await store.count(now()), 1)
    }))

  it('leaves a return when what came is later than their leaving, and none when it is not', () =>
    withSuggestions(async ({ app, issueId, roster, store }) => {
      let assign = async (personId: string, email: string) => {
        await seedArticle(app, issueId, `Z ${email}`, {
          at: now(),
          authors: [{ email, name: 'Bára' }],
        })
        let input = { by: MARIE, email, personId }
        return store.assign({ ...input, at: now() })
      }
      let leftOn = today().toString()
      let leaving = await seedFormer(app, { emails: [], leftOn, name: 'Dana Malá', roleName: null })
      let early = await assign(leaving, 'drive@external.test')
      assert.equal(early.kind === 'assigned' && early.isReturn, false)
      assert.equal(await store.count(now()), 0)
      let { id } = await personOf(roster, 'Barbora Šimková')
      let late = await assign(id, 'pozdeji@external.test')
      assert.equal(late.kind === 'assigned' && late.isReturn, true)
      assert.equal(await store.count(now()), 1)
    }))
})
