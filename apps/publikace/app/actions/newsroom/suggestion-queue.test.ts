import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { rosterPeople } from '../../data/schema.generated.ts'
import { seedSuggestions } from '../../seed-suggestions.server.ts'
import {
  SUGGESTED_LIST,
  suggestedPage,
  suggestionIdOf,
  withSuggestions,
} from './suggestion-test-setting.ts'

/** The card of the person, up to the next one. */
function cardOf(html: string, name: string): string {
  let card = html.split('id="suggestion-').find((each) => each.includes(`>${name}</`))
  if (card === undefined) throw new Error(`No card of ${name}.`)
  return card
}

describe('GET /newsroom?state=suggested', () => {
  it('shows a card for each address and the same count in the filter and the panel', () =>
    withSuggestions(async ({ app, browser, issueId }) => {
      await seedSuggestions(app, issueId)
      let html = await suggestedPage(browser)
      assert.match(html, />Redakce<span[^>]*>5<\/span>/)
      assert.match(html, /U těchto článků a obrazových děl/)
      assert.match(html, /Když přidáte nového člověka, jeho jméno se do hodiny zobrazí na webu\./)

      let anna = cardOf(html, 'Anna Veselá')
      assert.match(anna, /<dt[^>]*>Příspěvek<\/dt>/)
      assert.match(anna, /href="\/issues\/VDM_2026_6\?[^"]*#article-/)
      assert.ok(
        anna.indexOf('Přidat nového člověka…') < anna.indexOf('Přidat e-mail někomu ze soupisky…'),
      )

      let barbora = cardOf(html, 'Barbora Šimková')
      assert.match(barbora, /Obrazová díla · 4 díla · VDM_2026_6/)
      assert.match(barbora, /Jména v podpisu děl: Barbora Šimková/)
      assert.match(barbora, /Barbora Šimková · mimo redakci/)
      assert.ok(
        barbora.indexOf('Přidat e-mail někomu ze soupisky…') <
          barbora.indexOf('Přidat nového člověka…'),
      )

      assert.match(
        cardOf(html, 'Klára Benešová'),
        /Další jména u stejné adresy<\/dt><dd[^>]*>Filip Beneš</,
      )
      assert.match(cardOf(html, 'Petr Dlouhý'), /<summary[^>]*>Dalších 9 příspěvků</)
      let ema = cardOf(html, 'Ema Krátká')
      assert.match(ema, /#group-/)
      assert.match(ema, /Jména v podpisu děl: Ema Krátká, Jan Kolář, Zuzana Bílá a další 1/)
    }))

  it('keys each card and its step, so the runtime moves neither focus nor what is open', () =>
    withSuggestions(async ({ app, browser, issueId, store }) => {
      await seedSuggestions(app, issueId)
      let id = await suggestionIdOf(store, 'anna.vesela@external.test')
      let html = await suggestedPage(browser)
      assert.ok(html.includes(`<li data-rmx-key="suggestion-${id}" id="suggestion-${id}"`))
      assert.match(cardOf(html, 'Anna Veselá'), /<form [^>]*data-rmx-key="dismissal"/)
    }))

  it('keeps the person’s address out of every address of the app', () =>
    withSuggestions(async ({ app, browser, issueId, store }) => {
      await seedSuggestions(app, issueId)
      let id = await suggestionIdOf(store, 'anna.vesela@external.test')
      let pages = [
        await suggestedPage(browser, '/newsroom?state=suggested&q=anna'),
        await suggestedPage(browser, `/newsroom/suggestions/${id}/add`),
        await suggestedPage(browser, `/newsroom/suggestions/${id}/assign`),
      ]
      let fields = { email: 'anna.vesela@external.test', kind: 'article' }
      await browser.post(`/newsroom/suggestions/${id}/dismiss`, fields, SUGGESTED_LIST)
      pages.push(await suggestedPage(browser))
      assert.match(pages.at(-1) ?? '', /undo=/)
      for (let html of pages) {
        for (let [, address] of html.matchAll(/(?:href|action)="(\/(?:newsroom|issues)[^"]*)"/g)) {
          assert.doesNotMatch(address ?? '', /external|%40|@/)
        }
      }
    }))

  it('searches the proposals and says of the other filters where somebody is', () =>
    withSuggestions(async ({ app, browser, issueId }) => {
      await seedSuggestions(app, issueId)
      let html = await suggestedPage(browser, '/newsroom?state=suggested&q=benes')
      assert.match(html, />Klára Benešová</)
      assert.doesNotMatch(html, />Anna Veselá</)
      assert.match(html, /<input name="state" type="hidden" value="suggested"/)
      assert.match(html, />Redakce<span[^>]*>5<\/span>/)

      let elsewhere = await suggestedPage(browser, '/newsroom?q=simkova')
      assert.match(elsewhere, /Mimo redakci odpovídá hledání „simkova“ 1 člověk\./)
      assert.match(elsewhere, /Hledání odpovídá i 1 návrh\./)
      assert.match(elsewhere, /href="\/newsroom\?state=suggested(&amp;|&)q=simkova"/)
    }))

  it('says that nobody waits, and counts nothing in the panel', () =>
    withSuggestions(async ({ browser }) => {
      let html = await suggestedPage(browser)
      assert.match(html, /Žádný návrh nečeká/)
      assert.doesNotMatch(html, /U těchto článků a obrazových děl/)
      assert.doesNotMatch(html, />Redakce<span/)
    }))

  it('leads to the proposals from a roster without people', () =>
    withSuggestions(async ({ app, browser, issueId }) => {
      await app.database.query(rosterPeople).delete()
      assert.doesNotMatch(await suggestedPage(browser, '/newsroom'), /Zobrazit návrhy/)
      await seedSuggestions(app, issueId)
      let html = await suggestedPage(browser, '/newsroom')
      assert.match(html, /V soupisce nikdo není/)
      assert.match(html, /Přidat člověka/)
      assert.match(html, /Zobrazit návrhy/)
    }))
})
