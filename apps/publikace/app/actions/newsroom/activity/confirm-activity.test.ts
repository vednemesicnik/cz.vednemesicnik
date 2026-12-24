import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { describe, it } from 'remix/test'

import { rosterPeople } from '../../../data/schema.generated.ts'
import { activityPage, namesOf, rowOf, withActivityStates } from './activity-test-setting.ts'

const PAGE = '/newsroom/activity'

/** The address the toast's _Vrátit_ posts to. */
function undoOf(html: string): string {
  let found = /action="([^"]*undo=[^"]*)"/.exec(html)
  if (found === null) throw new Error('The page offers no undo.')
  return (found[1] ?? '').replaceAll('&amp;', '&')
}

describe('POST /newsroom/activity/:id/confirm', () => {
  it('ends the round and leads to whoever took the place', () =>
    withActivityStates(async ({ browser, roundOf }) => {
      let { id } = await roundOf('Ondřej Beneš')
      let answer = await browser.post(`${PAGE}/${id}/confirm`, {}, PAGE)
      assert.equal(answer.status, 303)
      assert.equal(answer.headers.get('Location'), PAGE)
      assert.equal((await roundOf('Ondřej Beneš')).outcome, 'confirmed')

      let html = await activityPage(browser)
      assert.equal(namesOf(html).includes('Ondřej Beneš'), false)
      assert.match(html, /Ondřej Beneš pokračuje\. Další dotaz přijde na řadu nejdřív 1\. /)
      assert.match(rowOf(html, 'Klára Dvořáková'), /autofocus/)
      let staying = await activityPage(browser, `${PAGE}?state=staying`)
      assert.equal(namesOf(staying).includes('Ondřej Beneš'), true)
    }))

  it('takes the answer back within the same filter', () =>
    withActivityStates(async ({ browser, roundOf }) => {
      let { id } = await roundOf('Karel Pokorný')
      await browser.post(`${PAGE}/${id}/confirm?state=unreachable`, {}, PAGE)
      let undo = undoOf(await activityPage(browser, `${PAGE}?state=unreachable`))
      let answer = await browser.post(undo, {}, PAGE)
      assert.equal(answer.headers.get('Location'), `${PAGE}?state=unreachable`)
      assert.equal((await roundOf('Karel Pokorný')).outcome, null)

      let html = await activityPage(browser, `${PAGE}?state=unreachable`)
      assert.match(html, /Karel Pokorný je znovu ve skupině Nejde se zeptat\./)
      assert.match(rowOf(html, 'Karel Pokorný'), /data-changed/)
      assert.match(rowOf(html, 'Karel Pokorný'), /autofocus/)

      await browser.post(undo, {}, PAGE)
      assert.match(await activityPage(browser), /Stav se mezitím změnil\. Zápis už nejde vrátit\./)
    }))

  it('offers no undo of an answer somebody gave first', () =>
    withActivityStates(async ({ browser, roundOf }) => {
      let { id } = await roundOf('Marek Šťastný')
      await browser.post(`${PAGE}/${id}/confirm`, {}, PAGE)
      let html = await activityPage(browser)
      assert.match(html, /Marek Šťastný pokračuje\./)
      assert.doesNotMatch(html, /undo=/)
    }))

  it('refuses a proofreader, and the round runs on', () =>
    withActivityStates(async ({ app, roundOf }) => {
      let { id } = await roundOf('Ondřej Beneš')
      let proofreader = app.browser()
      await proofreader.signInAs('lenka@vednemesicnik.test', 'Lenka Svobodová', undefined, {
        isEditor: false,
        isProofreader: true,
      })
      let answer = await proofreader.post(`${PAGE}/${id}/confirm`, {}, '/proofreading')
      assert.equal(answer.status, 403)
      assert.equal((await roundOf('Ondřej Beneš')).outcome, null)
    }))

  it('writes nothing for somebody outside the newsroom or no longer on the roster', () =>
    withActivityStates(async ({ app, browser, roundOf }) => {
      let { id } = await roundOf('Daniel Bartoš')
      await browser.post(`${PAGE}/${id}/confirm`, {}, PAGE)
      assert.equal((await roundOf('Daniel Bartoš')).outcome, 'dropped')
      assert.match(await activityPage(browser), /Daniel Bartoš už je mimo redakci\./)

      let gone = await roundOf('Eva Adamová')
      await app.database.deleteMany(rosterPeople, { where: { name: 'Eva Adamová' } })
      await browser.post(`${PAGE}/${gone.id}/confirm`, {}, PAGE)
      assert.match(await activityPage(browser), /Záznam už v soupisce není\./)

      let unknown = await browser.post(`${PAGE}/${newRowId()}/confirm`, {}, PAGE)
      assert.equal(unknown.status, 303)
      assert.equal((await browser.post(`${PAGE}/nobody/confirm`, {}, PAGE)).status, 404)
    }))
})
