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

const ANNA = { email: 'anna.vesela@external.test', name: 'Anna Veselá' }
/** Where the focus goes when no card stays to hold it. */
const FOCUSED_HEADING = /<h1 [^>]*autofocus/
const FIELDS = { email: ANNA.email, kind: 'article' }

describe('POST /newsroom/suggestions/:id/dismiss', () => {
  it('keeps the card for one load, counts it no more and does not ask again', () =>
    withSuggestions(async ({ app, browser, issueId, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let path = `/newsroom/suggestions/${await suggestionIdOf(store, ANNA.email)}/dismiss?state=suggested`
      let answer = await browser.post(path, FIELDS, SUGGESTED_LIST)
      assert.equal(answer.headers.get('Location'), SUGGESTED_LIST)

      let html = await suggestedPage(browser)
      assert.match(html, /Vyřazeno/)
      assert.match(html, /Návrh je vyřazený\. Další článek z této adresy/)
      assert.doesNotMatch(html, />Redakce<span/)
      assert.doesNotMatch(html, /Vyřadit návrh/)

      await seedArticle(app, issueId, 'Druhý článek', { at: now(), authors: [ANNA] })
      assert.match(await suggestedPage(browser), /Žádný návrh nečeká/)
    }))

  it('takes the dismissal back, and says when there is nothing to bring back', () =>
    withSuggestions(async ({ app, browser, issueId, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let path = `/newsroom/suggestions/${await suggestionIdOf(store, ANNA.email)}/dismiss?state=suggested`
      await browser.post(path, FIELDS, SUGGESTED_LIST)
      let undo = undoOf(await suggestedPage(browser))
      await browser.post(undo, {}, SUGGESTED_LIST)
      let html = await suggestedPage(browser)
      assert.match(html, /Návrh je zpátky\./)
      assert.match(html, /Vyřadit návrh/)

      let by = { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' }
      let person = { emails: [ANNA.email], joinedOn: null, name: ANNA.name, roleIds: [] }
      await store.confirm({ at: now(), by, email: ANNA.email, isReturnSeen: false, person })
      await browser.post(undo, {}, SUGGESTED_LIST)
      let gone = await suggestedPage(browser)
      assert.match(gone, /Návrh už tu není\./)
      assert.match(gone, FOCUSED_HEADING)
    }))

  it('offers no undo of what somebody else dismissed first', () =>
    withSuggestions(async ({ app, browser, issueId, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let path = `/newsroom/suggestions/${await suggestionIdOf(store, ANNA.email)}/dismiss?state=suggested`
      await browser.get(SUGGESTED_LIST)
      await store.dismiss({ at: now(), email: ANNA.email, kinds: ['article'] })
      await browser.post(path, FIELDS, SUGGESTED_LIST)
      let html = await suggestedPage(browser)
      assert.match(html, /Návrh je vyřazený\./)
      assert.doesNotMatch(html, /undo=/)
      assert.match(html, FOCUSED_HEADING)
    }))

  it('is an editor-in-chief’s only', () =>
    withSuggestions(async ({ app, issueId, store }) => {
      await seedArticle(app, issueId, 'Město', { at: now(), authors: [ANNA] })
      let id = await suggestionIdOf(store, ANNA.email)
      let stranger = app.browser()
      let answer = await stranger.get(`/newsroom/suggestions/${id}/add`)
      assert.equal(answer.status, 303)
      assert.match(answer.headers.get('Location') ?? '', /sign-in/)

      let proofreader = app.browser()
      let access = { isEditor: false, isProofreader: true }
      await proofreader.signInAs('lenka.svobodova@vednemesicnik.test', 'Lenka', undefined, access)
      for (let step of ['add', 'assign', 'dismiss', 'return']) {
        let path = `/newsroom/suggestions/${id}/${step}`
        assert.equal((await proofreader.post(path, FIELDS, '/proofreading')).status, 403)
      }
      assert.equal(await store.count(now()), 1)
    }))
})
