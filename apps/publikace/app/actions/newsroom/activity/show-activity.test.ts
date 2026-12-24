import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { activityPage, namesOf, rowOf, withActivityStates } from './activity-test-setting.ts'

describe('GET /newsroom/activity', () => {
  it('opens on those an answer is waited for, whoever has the least time first', () =>
    withActivityStates(async ({ browser }) => {
      let html = await activityPage(browser)
      assert.deepEqual(namesOf(html).slice(0, 4), [
        'Eva Adamová',
        'Ondřej Beneš',
        'Klára Dvořáková',
        'Filip Jelínek',
      ])
      let names = namesOf(html)
      assert.ok(names.indexOf('Daniel Hrubý') > names.indexOf('Cyril Čapek'), 'undated last')
      assert.match(rowOf(html, 'Eva Adamová'), /Poslední upozornění/)
      assert.match(rowOf(html, 'Eva Adamová'), /data-tone="urgent"/)
      assert.match(rowOf(html, 'Filip Jelínek'), /dotaz z 1\. \d/)
      assert.match(rowOf(html, 'Adam Bartoš'), /První připomínka[\s\S]*nejdřív/)
      assert.match(rowOf(html, 'Daniel Hrubý'), /Dotaz zatím neodešel[\s\S]*není známo/)
      assert.match(html, /aria-label="Zapsat, že pokračuje: Eva Adamová"/)
    }))

  it('says why nobody can be asked, with an answer to write only where a round runs', () =>
    withActivityStates(async ({ browser }) => {
      let html = await activityPage(browser, '/newsroom/activity?state=unreachable')
      assert.deepEqual(namesOf(html), [
        'Hynek Kolář',
        'Tereza Malá',
        'Karel Pokorný',
        'Matyáš Kučera',
      ])
      assert.match(rowOf(html, 'Tereza Malá'), /Poslední upozornění se Publikace pokouší odeslat/)
      assert.match(rowOf(html, 'Tereza Malá'), /\/newsroom\/[a-z0-9]+\/edit/)
      assert.match(rowOf(html, 'Karel Pokorný'), /Dotaz stále běží[\s\S]*Zapsat, že pokračuje/)
      assert.doesNotMatch(rowOf(html, 'Matyáš Kučera'), /<button/)
    }))

  it('says who goes on and who left, how and until when the link takes them back', () =>
    withActivityStates(async ({ browser }) => {
      let staying = await activityPage(browser, '/newsroom/activity?state=staying')
      assert.deepEqual(namesOf(staying), ['Marek Šťastný', 'Adam Zeman'])
      assert.match(rowOf(staying, 'Adam Zeman'), /zpátky v redakci/)

      let outside = await activityPage(browser, '/newsroom/activity?state=outside')
      assert.deepEqual(namesOf(outside), [
        'Filip Čapek',
        'Daniel Bartoš',
        'Karel Jelínek',
        'Hynek Hrubý',
      ])
      assert.match(rowOf(outside, 'Filip Čapek'), /jen v soupisce[\s\S]*se nepotvrdilo/)
      assert.doesNotMatch(rowOf(outside, 'Daniel Bartoš'), /jen v soupisce/)
      assert.match(rowOf(outside, 'Karel Jelínek'), /Odchod[\s\S]*jen v soupisce/)
      assert.match(rowOf(outside, 'Hynek Hrubý'), /Bez odpovědi[\s\S]*jen v soupisce/)
      assert.match(outside, /\/newsroom\?state=former&amp;q=Filip/)
      assert.doesNotMatch(outside, /Zapsat, že pokračuje:/)
    }))

  it('says why the others were not asked, over several pages', () =>
    withActivityStates(async ({ browser }) => {
      let first = await activityPage(browser, '/newsroom/activity?state=not-asked')
      let second = await activityPage(browser, '/newsroom/activity?state=not-asked&page=2')
      assert.equal(namesOf(first).length, 20)
      let both = first + second
      assert.match(rowOf(both, 'Adam Pokorný'), /Odpověď na minulý dotaz/)
      assert.match(rowOf(both, 'Marie Horáková'), /Příchod nebo návrat/)
    }))

  it('refuses a proofreader', () =>
    withActivityStates(async ({ app }) => {
      let proofreader = app.browser()
      await proofreader.signInAs('lenka@vednemesicnik.test', 'Lenka Svobodová', undefined, {
        isEditor: false,
        isProofreader: true,
      })
      let answer = await proofreader.get('/newsroom/activity')
      assert.equal(answer.status, 403)
    }))
})
