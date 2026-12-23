import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { createRosterRoleStore } from '../../data/roster-roles.server.ts'
import { rosterPersonRoles } from '../../data/schema.generated.ts'
import { now } from '../../domain/time.ts'
import { seedArticle, seedBatch } from '../../test-app.server.ts'
import {
  suggestedPage,
  SUGGESTED_LIST,
  suggestionIdOf,
  withSuggestions,
} from './suggestion-test-setting.ts'

const ANNA = { email: 'anna.vesela@external.test', name: 'Anna Veselá' }

/** The names of the roles the form has checked. */
function checkedCount(html: string): number {
  return (html.match(/<input[^>]*>/g) ?? []).filter(
    (input) => input.includes('name="role"') && /\schecked\b/.test(input),
  ).length
}

describe('/newsroom/suggestions/:id/add', () => {
  it('proposes the writer’s role for an article and adds the person as the form was sent', () =>
    withSuggestions(async ({ app, browser, issueId, roster, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let path = `/newsroom/suggestions/${await suggestionIdOf(store, ANNA.email)}/add?state=suggested`
      let form = await suggestedPage(browser, path)
      assert.match(form, /value="Anna Veselá"/)
      assert.match(form, /Přidáním člověka do redakce zveřejníte jeho jméno\./)
      assert.match(form, /<input[^>]*name="email"[^>]*type="hidden"/)
      assert.equal(checkedCount(form), 1)
      let roles = await roster.listRoles()
      let writer = roles.find(({ name }) => name === 'Redaktorka/redaktor')!
      let editor = roles.find(({ name }) => name === 'Korektorka/korektor')!
      let checked = (form.match(/<input[^>]*>/g) ?? []).find((input) => /\schecked\b/.test(input))
      assert.match(checked ?? '', new RegExp(writer.id))

      let fields = new URLSearchParams({ joinedOn: '', name: 'Anna Veselá Nová', role: editor.id })
      fields.append('email', ANNA.email)
      let answer = await browser.post(path, fields, path)
      assert.equal(answer.headers.get('Location'), SUGGESTED_LIST)
      let person = (await roster.listPeople()).find(({ emails }) => emails.includes(ANNA.email))
      assert.equal(person?.name, 'Anna Veselá Nová')
      assert.equal(person?.isInNewsroom, true)
      assert.deepEqual(
        person?.roles.map(({ name }) => name),
        ['Korektorka/korektor'],
      )
      let list = await suggestedPage(browser)
      assert.match(list, /Žádný návrh nečeká/)
      assert.match(list, /Anna Veselá Nová/)
    }))

  it('offers and saves the name without the invisible character it was sent with', () =>
    withSuggestions(async ({ app, browser, issueId, roster, store }) => {
      let pasted = { ...ANNA, name: 'Anna Ve\u200bselá' }
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [pasted] })
      let path = `/newsroom/suggestions/${await suggestionIdOf(store, ANNA.email)}/add`
      assert.match(await suggestedPage(browser, path), /value="Anna Veselá"/)

      let [role] = await roster.listRoles()
      let fields = new URLSearchParams({ joinedOn: '', name: pasted.name, role: role!.id })
      fields.append('email', ANNA.email)
      await browser.post(path, fields, path)
      let person = (await roster.listPeople()).find(({ emails }) => emails.includes(ANNA.email))
      assert.equal(person?.name, 'Anna Veselá')
    }))

  it('keeps the writer’s role chosen under another name, and chooses none once it is gone', () =>
    withSuggestions(async ({ app, browser, issueId, roster, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let path = `/newsroom/suggestions/${await suggestionIdOf(store, ANNA.email)}/add`
      let roles = createRosterRoleStore(app.database)
      let writer = (await roster.listRoles()).find(({ name }) => name === 'Redaktorka/redaktor')!
      let role = { name: 'Autorka/autor', webLabel: 'Autoři' }
      await roles.edit({ id: writer.id, role, seen: writer })
      assert.equal(checkedCount(await suggestedPage(browser, path)), 1)

      await app.database.deleteMany(rosterPersonRoles, { where: { role_id: writer.id } })
      assert.equal((await roles.remove(writer.id)).kind, 'removed')
      assert.equal(checkedCount(await suggestedPage(browser, path)), 0)
    }))

  it('says that a chosen role was removed meanwhile, and adds nobody', () =>
    withSuggestions(async ({ app, browser, issueId, roster, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let path = `/newsroom/suggestions/${await suggestionIdOf(store, ANNA.email)}/add`
      let unused = (await roster.listRoles()).find(({ name }) => name === 'Poradkyně/poradce')!
      await createRosterRoleStore(app.database).remove(unused.id)
      let fields = { email: ANNA.email, joinedOn: '', name: ANNA.name, role: unused.id }
      let answer = await browser.post(path, fields, path)
      assert.equal(answer.status, 400)
      assert.match(await textOf(answer), /Vybraná role už v seznamu není\./)
      assert.equal(await store.count(now()), 1)
    }))

  it('chooses no role for artworks and says so', () =>
    withSuggestions(async ({ app, browser, issueId, store }) => {
      let article = await seedArticle(app, issueId, 'Město', { at: now() })
      await seedBatch(app, article, issueId, { at: now(), provider: ANNA })
      let id = await suggestionIdOf(store, ANNA.email)
      let form = await suggestedPage(browser, `/newsroom/suggestions/${id}/add`)
      assert.equal(checkedCount(form), 0)
      assert.match(form, /Vyberte roli podle toho, co člověk v redakci dělá\./)
    }))

  it('names the given address among more and gives it focus once it is the only one', () =>
    withSuggestions(async ({ app, browser, issueId, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let path = `/newsroom/suggestions/${await suggestionIdOf(store, ANNA.email)}/add`
      let post = async (intent: string, emails: string[]) => {
        let fields = new URLSearchParams({ intent, joinedOn: '', name: ANNA.name })
        for (let email of emails) fields.append('email', email)
        return (await (await browser.post(path, fields, path)).text()).replaceAll('\u00a0', ' ')
      }
      assert.match(await post('add-email', [ANNA.email]), />E-mail 1<\/span>/)
      let one = await post('remove-email-2', [ANNA.email, 'jina@external.test'])
      assert.match(one, /<div autofocus[^>]* id="person-email-1"/)
      assert.doesNotMatch(one, />E-mail 1<\/span>/)
    }))

  it('answers a wrong field in the form', () =>
    withSuggestions(async ({ app, browser, issueId, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let path = `/newsroom/suggestions/${await suggestionIdOf(store, ANNA.email)}/add`
      let answer = await browser.post(path, { email: ANNA.email, joinedOn: '', name: '' }, path)
      assert.equal(answer.status, 400)
      assert.match(await answer.text(), /Opravte/)
      assert.equal(await store.count(now()), 1)
    }))

  it('says whose the address is when another editor was first, and adds nobody', () =>
    withSuggestions(async ({ app, browser, issueId, roster, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let path = `/newsroom/suggestions/${await suggestionIdOf(store, ANNA.email)}/add?state=suggested`
      await browser.get(path)
      let eva = (await roster.listPeople()).find(({ name }) => name === 'Eva Adamová')!
      let by = { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' }
      await store.assign({
        at: now(),
        by,
        email: ANNA.email,
        isReturnSeen: false,
        personId: eva.id,
      })

      let fields = { email: ANNA.email, joinedOn: '', name: ANNA.name }
      await browser.post(path, fields, SUGGESTED_LIST)
      let html = await suggestedPage(browser)
      assert.match(html, /Adresu už má v soupisce Eva Adamová\. Vaše změny se neuložily\./)
      assert.equal(
        (await roster.listPeople()).some(({ name }) => name === ANNA.name),
        false,
      )

      assert.equal((await browser.get(path)).status, 303)
      assert.match(await suggestedPage(browser), /Návrh už tu není\./)
    }))

  it('says who has the address and fills in no name of theirs', () =>
    withSuggestions(async ({ app, browser, issueId, roster, store }) => {
      let shared = 'alzbeta.cerna@external.test'
      let earlier = now().subtract({ hours: 24 })
      let jana = { email: shared, name: 'Jana Černá' }
      let alzbeta = { email: shared, name: 'Alžběta Černá' }
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [alzbeta] })
      let pathOf = async () =>
        `/newsroom/suggestions/${await suggestionIdOf(store, shared)}/add?state=suggested`
      let empty = await suggestedPage(browser, await pathOf())
      assert.match(empty, /Stejnou adresu už má v soupisce Alžběta Černá \(mimo redakci\)\./)
      assert.doesNotMatch(empty, /value="Alžběta Černá"/)
      await seedArticle(app, issueId, 'Les', { at: earlier, authors: [jana] })
      let form = await suggestedPage(browser, await pathOf())
      assert.match(form, /value="Jana Černá"/)

      let action = /action="([^"]*\/add[^"]*)"/.exec(form)?.[1]?.replaceAll('&amp;', '&') ?? ''
      let [role] = await roster.listRoles()
      let fields = { email: shared, joinedOn: '', name: 'Jana Černá', role: role!.id }
      await browser.post(action, fields, SUGGESTED_LIST)
      let people = (await roster.listPeople()).filter(({ emails }) => emails.includes(shared))
      assert.deepEqual(people.map(({ isInNewsroom, name }) => [name, isInNewsroom]).toSorted(), [
        ['Alžběta Černá', false],
        ['Jana Černá', true],
      ])
      assert.equal(await store.count(now()), 0)
    }))

  it('adds nobody from a form that did not say somebody else has the address', () =>
    withSuggestions(async ({ app, browser, issueId, roster, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let path = `/newsroom/suggestions/${await suggestionIdOf(store, ANNA.email)}/add?state=suggested`
      let barbora = (await roster.listPeople()).find(({ name }) => name === 'Barbora Šimková')!
      let by = { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' }
      let input = { by, email: ANNA.email, isReturnSeen: false, personId: barbora.id }
      await store.assign({ ...input, at: now() })
      let [role] = await roster.listRoles()
      let fields = { email: ANNA.email, joinedOn: '', name: ANNA.name, role: role!.id }
      await browser.post(path, fields, SUGGESTED_LIST)
      let html = await suggestedPage(browser)
      assert.match(html, /Adresu už má v soupisce Barbora Šimková\. Vaše změny se neuložily\./)
      assert.equal(await store.count(now()), 1)
    }))

  it('does not exist under an address that names no contribution', () =>
    withSuggestions(async ({ browser }) => {
      assert.equal((await browser.get('/newsroom/suggestions/anna/add')).status, 404)
    }))
})
