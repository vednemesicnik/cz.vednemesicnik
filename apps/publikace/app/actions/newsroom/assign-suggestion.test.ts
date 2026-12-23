import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { now } from '../../domain/time.ts'
import { seedArticle } from '../../test-app.server.ts'
import {
  SUGGESTED_LIST,
  suggestedPage,
  suggestionIdOf,
  undoOf,
  withSuggestions,
} from './suggestion-test-setting.ts'

const BARBORA = { email: 'simkova.b@external.test', name: 'Barbora Šimková' }
const ANNA = { email: 'anna.vesela@external.test', name: 'Anna Veselá' }

/** The radio inputs of the listed people. */
function choicesOf(html: string): string[] {
  return (html.match(/<input[^>]*>/g) ?? []).filter((input) => input.includes('name="person"'))
}

describe('/newsroom/suggestions/:id/assign', () => {
  it('checks the only namesake, adds the address and takes it back', () =>
    withSuggestions(async ({ app, browser, issueId, roster, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [BARBORA] })
      let id = await suggestionIdOf(store, BARBORA.email)
      let path = `/newsroom/suggestions/${id}/assign?state=suggested`
      let choices = choicesOf(await suggestedPage(browser, path))
      let person = (await roster.listPeople()).find(({ name }) => name === BARBORA.name)!
      assert.equal(choices.length, 1)
      assert.match(choices[0] ?? '', /\schecked\b/)
      assert.match(choices[0] ?? '', /form="assign-form"/)

      let answer = await browser.post(path, { email: BARBORA.email, person: person.id }, path)
      assert.equal(answer.headers.get('Location'), SUGGESTED_LIST)
      assert.deepEqual((await roster.find(person.id))?.emails, [...person.emails, BARBORA.email])
      let html = await suggestedPage(browser)
      assert.match(
        html,
        /Barbora Šimková má teď v soupisce adresu simkova\.b@external\.test\. Zůstává mimo redakci\. Návrat můžete potvrdit na kartě\./,
      )

      await browser.post(undoOf(html), {}, SUGGESTED_LIST)
      assert.deepEqual((await roster.find(person.id))?.emails, person.emails)
      assert.match(await suggestedPage(browser), /Návrh je zpátky\./)
    }))

  it('gives nobody an address of somebody outside the newsroom, who can only return', () =>
    withSuggestions(async ({ app, browser, issueId, roster, store }) => {
      let alzbeta = { email: 'alzbeta.cerna@external.test', name: 'Alžběta Černá' }
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [alzbeta] })
      let path = `/newsroom/suggestions/${await suggestionIdOf(store, alzbeta.email)}/assign?state=suggested`
      assert.equal((await browser.get(path)).headers.get('Location'), SUGGESTED_LIST)
      assert.match(await suggestedPage(browser), /Adresu už má v soupisce Alžběta Černá\.</)

      let people = await roster.listPeople()
      let eva = people.find(({ name }) => name === 'Eva Adamová')!
      await browser.post(path, { email: alzbeta.email, person: eva.id }, SUGGESTED_LIST)
      let html = await suggestedPage(browser)
      assert.match(html, /Adresu už má v soupisce Alžběta Černá\. Vaše změny se neuložily\./)
      assert.deepEqual(await roster.listPeople(), people)
    }))

  it('looks for the surname first and then for what was typed, under the list’s own search', () =>
    withSuggestions(async ({ app, browser, issueId, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let path = `/newsroom/suggestions/${await suggestionIdOf(store, ANNA.email)}/assign`
      let nobody = await suggestedPage(browser, `${path}?state=suggested&q=anna`)
      assert.match(nobody, /Nikdo takový v soupisce není\./)
      assert.match(nobody, /value="Veselá"/)
      assert.match(nobody, /<input name="q" type="hidden" value="anna"/)

      let all = await suggestedPage(browser, `${path}?find=`)
      assert.equal(choicesOf(all).length, 6)
      assert.match(all, /Hledání odpovídá dalších 5 lidí\. Doplňte jméno nebo e-mail\./)
      assert.equal(
        choicesOf(all).some((input) => /\schecked\b/.test(input)),
        false,
      )
    }))

  it('finds the namesake the address came with only as another name', () =>
    withSuggestions(async ({ app, browser, issueId, store }) => {
      let eva = { email: ANNA.email, name: 'Eva Adamová' }
      let earlier = now().subtract({ hours: 48 })
      await seedArticle(app, issueId, 'Starší', { at: earlier, authors: [eva] })
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let path = `/newsroom/suggestions/${await suggestionIdOf(store, ANNA.email)}/assign`
      let html = await suggestedPage(browser, path)
      assert.match(html, /value="Adamová"/)
      assert.equal(choicesOf(html).length, 1)
      assert.match(choicesOf(html)[0] ?? '', /\schecked\b/)
    }))

  it('keys each person, so a choice never passes to whoever a search puts in the place', () =>
    withSuggestions(async ({ app, browser, issueId, roster, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [BARBORA] })
      let path = `/newsroom/suggestions/${await suggestionIdOf(store, BARBORA.email)}/assign`
      let eva = (await roster.listPeople()).find(({ name }) => name === 'Eva Adamová')!
      let html = await suggestedPage(browser, `${path}?find=eva`)
      assert.ok(html.includes(`<label data-radio-row="" data-rmx-key="${eva.id}"`))
      for (let listed of [html, await suggestedPage(browser, `${path}?find=`)]) {
        assert.equal(
          choicesOf(listed).some((input) => /\schecked\b/.test(input)),
          false,
        )
      }
    }))

  it('searches by Enter, unlike the list under it', () =>
    withSuggestions(async ({ app, browser, issueId, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let path = `/newsroom/suggestions/${await suggestionIdOf(store, ANNA.email)}/assign`
      let forms = (await (await browser.get(path)).text()).match(/<form [\s\S]*?<\/form>/g) ?? []
      let search = forms.find((form) => form.includes('name="find"')) ?? ''
      assert.match(search, /type="search"/)
      assert.doesNotMatch(search, /data-search-while-typing/)
    }))

  it('asks for a person when none was chosen and keeps the search', () =>
    withSuggestions(async ({ app, browser, issueId, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let path = `/newsroom/suggestions/${await suggestionIdOf(store, ANNA.email)}/assign?find=eva`
      let answer = await browser.post(path, { email: ANNA.email }, path)
      assert.equal(answer.status, 400)
      let html = await answer.text()
      assert.match(html, /Vyberte člověka, kterému adresa patří\./)
      assert.equal(choicesOf(html).length, 1)
    }))

  it('does not take back what another change came after', () =>
    withSuggestions(async ({ app, browser, issueId, roster, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let path = `/newsroom/suggestions/${await suggestionIdOf(store, ANNA.email)}/assign`
      let eva = (await roster.listPeople()).find(({ name }) => name === 'Eva Adamová')!
      await browser.post(path, { email: ANNA.email, person: eva.id }, path)
      let undo = undoOf(await suggestedPage(browser, '/newsroom'))
      await roster.setState({
        at: now().add({ seconds: 1 }),
        by: { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' },
        id: eva.id,
        isInNewsroom: false,
        today: Temporal.PlainDate.from('2026-12-22'),
      })
      await browser.post(undo, {}, '/newsroom')
      assert.ok((await roster.find(eva.id))?.emails.includes(ANNA.email))
      assert.match(await suggestedPage(browser, '/newsroom'), /Záznam se mezitím změnil\./)
    }))

  it('says that the chosen person is gone and keeps the proposal', () =>
    withSuggestions(async ({ app, browser, issueId, roster, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let path = `/newsroom/suggestions/${await suggestionIdOf(store, ANNA.email)}/assign`
      let eva = (await roster.listPeople()).find(({ name }) => name === 'Eva Adamová')!
      await browser.get(path)
      await roster.remove(eva.id, now())
      await browser.post(path, { email: ANNA.email, person: eva.id }, path)
      assert.match(await suggestedPage(browser, '/newsroom'), /Vaše změny se neuložily\./)
      assert.equal(await store.count(now()), 1)
    }))
})
