import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { RosterStore } from '../../data/roster.server.ts'
import { articleAuthors } from '../../data/schema.generated.ts'
import { today } from '../../domain/roster-list.ts'
import { now } from '../../domain/time.ts'
import { seedReturns } from '../../seed-returns.server.ts'
import { seedArticle } from '../../test-app.server.ts'
import {
  cardOf,
  SUGGESTED_LIST,
  suggestedPage,
  suggestionIdOf,
  undoOf,
  withSuggestions,
} from './suggestion-test-setting.ts'

const ALZBETA = { email: 'alzbeta.cerna@external.test', name: 'Alžběta Černá' }
const BY = { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' }
/** Where the focus goes once the card is gone. */
const FOCUSED_HEADING = /<h1 [^>]*autofocus/

async function personOf(roster: RosterStore, name: string) {
  let person = (await roster.listPeople()).find((each) => each.name === name)
  if (person === undefined) throw new Error(`Nobody is called ${name}.`)
  return person
}

/** The labels of the card's steps, in their order. */
function stepsOf(card: string): string[] {
  return ['Vrátit do redakce', 'Přidat nového člověka…', 'Přidat e-mail někomu ze soupisky…']
    .filter((label) => card.includes(label))
    .toSorted((left, right) => card.indexOf(left) - card.indexOf(right))
}

function pathOf(id: string): string {
  return `/newsroom/suggestions/${id}/return?state=suggested`
}

describe('the card of a return', () => {
  it('says who it is by the roster, since when and with what roles', () =>
    withSuggestions(async ({ app, browser, issueId }) => {
      await seedReturns(app, issueId)
      let html = await suggestedPage(browser)
      let alzbeta = cardOf(html, 'Alžběta Černá')
      assert.match(alzbeta, />Mimo redakci</)
      assert.match(alzbeta, /Mimo redakci od<\/dt><dd[^>]*>30\. 6\. 2026</)
      assert.match(alzbeta, /Role<\/dt><dd[^>]*>Redaktorka\/redaktor</)
      assert.match(alzbeta, />Příspěvek po odchodu</)
      assert.doesNotMatch(alzbeta, /Jméno u příspěvku|Stejné jméno v soupisce/)
      assert.deepEqual(stepsOf(alzbeta), ['Vrátit do redakce'])

      let jan = cardOf(html, 'Jan Říha')
      assert.match(jan, /Mimo redakci od<\/dt><dd[^>]*>není známo</)
      assert.match(jan, /Role<\/dt><dd[^>]*>bez role</)
      assert.match(jan, />Příspěvek</)

      let barbora = cardOf(html, 'Barbora Šimková')
      assert.match(barbora, /Jméno u příspěvku<\/dt><dd[^>]*>Bára Dvořáková</)
      assert.deepEqual(stepsOf(barbora), ['Vrátit do redakce'])
    }))

  it('warns of another name and leads to the record, back to the proposals once it is saved', () =>
    withSuggestions(async ({ app, browser, issueId, roster }) => {
      await seedReturns(app, issueId)
      let barbora = await personOf(roster, 'Barbora Šimková')
      let html = await suggestedPage(browser)
      let path = `/newsroom/${barbora.id}/edit?state=suggested`
      let card = cardOf(html, barbora.name)
      assert.match(card, /U příspěvku je jiné jméno/)
      assert.ok(card.includes(`href="${path}"`))
      assert.ok(card.indexOf('Upravit člověka…') < card.indexOf('Vrátit do redakce'))
      assert.doesNotMatch(cardOf(html, 'Alžběta Černá'), /jiné jméno|Upravit člověka/)

      let fields = new URLSearchParams({
        name: 'Bára Dvořáková',
        shownAt: barbora.changedAt.toString({ smallestUnit: 'millisecond' }),
      })
      for (let email of barbora.emails) fields.append('email', email)
      for (let { id } of barbora.roles) fields.append('role', id)
      let saved = await browser.post(path, fields, path)
      assert.equal(saved.headers.get('Location'), SUGGESTED_LIST)
      let settled = await suggestedPage(browser)
      assert.match(settled, FOCUSED_HEADING)
      assert.doesNotMatch(cardOf(settled, 'Bára Dvořáková'), /jiné jméno/)
    }))

  it('recommends no return when the name is somebody else’s on the roster', () =>
    withSuggestions(async ({ app, browser, issueId }) => {
      let variantOf = async (name: string) => {
        let card = cardOf(await suggestedPage(browser), 'Barbora Šimková')
        assert.match(card, new RegExp(`Jméno u příspěvku</dt><dd[^>]*>${name}`))
        return /<button [^>]*data-variant="(\w+)"[^>]*>Vrátit do redakce/.exec(card)?.[1]
      }
      let email = 'barbora.simkova@external.test'
      let first = await seedArticle(app, issueId, 'První', {
        at: now(),
        authors: [{ email, name: 'Bára Dvořáková' }],
      })
      assert.equal(await variantOf('Bára Dvořáková'), 'solid')
      await app.database.updateMany(
        articleAuthors,
        { name: 'Eva Adamová' },
        { where: { article_id: first.articleId } },
      )
      assert.equal(await variantOf('Eva Adamová'), 'outline')
    }))

  it('offers to bring the proposal back, not the person, once it is dismissed', () =>
    withSuggestions(async ({ app, browser, issueId, store }) => {
      await seedArticle(app, issueId, 'Po odchodu', { at: now(), authors: [ALZBETA] })
      let id = await suggestionIdOf(store, ALZBETA.email)
      let fields = { email: ALZBETA.email, kind: 'article' }
      await browser.post(
        `/newsroom/suggestions/${id}/dismiss?state=suggested`,
        fields,
        SUGGESTED_LIST,
      )
      let card = cardOf(await suggestedPage(browser), ALZBETA.name)
      assert.match(card, />Vyřazeno</)
      assert.match(card, />Vrátit návrh</)
      assert.match(card, /Mimo redakci od/)
      assert.deepEqual(stepsOf(card), [])
    }))
})

describe('/newsroom/suggestions/:id/return', () => {
  it('brings the person back at once, and outside again since the same day', () =>
    withSuggestions(async ({ app, browser, issueId, roster, store }) => {
      await seedArticle(app, issueId, 'Po odchodu', { at: now(), authors: [ALZBETA] })
      let path = pathOf(await suggestionIdOf(store, ALZBETA.email))
      let { id } = await personOf(roster, ALZBETA.name)
      let fields = { email: ALZBETA.email, person: id }
      let answer = await browser.post(path, fields, SUGGESTED_LIST)
      assert.equal(answer.headers.get('Location'), SUGGESTED_LIST)
      assert.equal((await roster.find(id))?.isInNewsroom, true)
      let html = await suggestedPage(browser)
      assert.match(html, /Alžběta Černá je v redakci\. Jméno se na webu zobrazí do hodiny\./)
      assert.match(html, /Žádný návrh nečeká/)
      assert.match(html, FOCUSED_HEADING)

      let undo = undoOf(html)
      assert.doesNotMatch(undo, /external|%40|@/)
      await browser.post(undo, {}, SUGGESTED_LIST)
      let person = await roster.find(id)
      assert.equal(person?.isInNewsroom, false)
      assert.equal(person?.leftOn?.toString(), '2026-06-30')
      let back = await suggestedPage(browser)
      assert.match(back, /Návrh je zpátky\./)
      assert.match(cardOf(back, ALZBETA.name), /Vrátit do redakce/)
    }))

  it('says what happened meanwhile, and offers no undo of what somebody else did', () =>
    withSuggestions(async ({ app, browser, issueId, roster, store }) => {
      await seedArticle(app, issueId, 'Po odchodu', { at: now(), authors: [ALZBETA] })
      let path = pathOf(await suggestionIdOf(store, ALZBETA.email))
      let { id } = await personOf(roster, ALZBETA.name)
      let fields = { email: ALZBETA.email, person: id }
      let answerTo = async () => {
        await browser.post(path, fields, SUGGESTED_LIST)
        return suggestedPage(browser)
      }
      let at = now()
      await store.dismiss({ at, email: ALZBETA.email, kinds: ['article'] })
      assert.match(await answerTo(), /Návrh mezitím někdo vyřadil\. Vaše změny se neuložily\./)
      await store.restore({ at: now(), undone: at })

      let state = { by: BY, id, isInNewsroom: true, today: today() }
      await roster.setState({ ...state, at: now() })
      let html = await answerTo()
      assert.match(html, /Alžběta Černá je v redakci\./)
      assert.doesNotMatch(html, /undo=/)

      await roster.remove(id, now())
      assert.match(await answerTo(), /Záznam už v soupisce není\. Vaše změny se neuložily\./)
    }))

  it('takes back nothing once the record was changed again', () =>
    withSuggestions(async ({ app, browser, issueId, roster, store }) => {
      await seedArticle(app, issueId, 'Po odchodu', { at: now(), authors: [ALZBETA] })
      let path = pathOf(await suggestionIdOf(store, ALZBETA.email))
      let person = await personOf(roster, ALZBETA.name)
      await browser.post(path, { email: ALZBETA.email, person: person.id }, SUGGESTED_LIST)
      let undo = undoOf(await suggestedPage(browser))
      let returned = (await roster.find(person.id))!
      await roster.edit({
        at: returned.changedAt.add({ seconds: 1 }),
        by: BY,
        id: person.id,
        person: {
          emails: [ALZBETA.email],
          joinedOn: null,
          name: 'Alžběta Nová',
          roleIds: person.roles.map((role) => role.id),
        },
        shownAt: returned.changedAt,
      })
      await browser.post(undo, {}, SUGGESTED_LIST)
      assert.equal((await roster.find(person.id))?.isInNewsroom, true)
      assert.match(await suggestedPage(browser), /Záznam se mezitím změnil\./)
    }))
})
