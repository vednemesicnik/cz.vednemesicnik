import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { activityPage, withActivityStates } from './activity-test-setting.ts'

const WARNED = ['Eva Adamová', 'Ondřej Beneš', 'Klára Dvořáková', 'Filip Jelínek']

describe('the warning over the roster', () => {
  it('stands in every filter and search while a final warning runs, and goes with the last answer', () =>
    withActivityStates(async ({ browser, roundOf }) => {
      for (let path of ['/newsroom', '/newsroom?state=former', '/newsroom?q=nikdo']) {
        assert.match(await activityPage(browser, path), /Pokud neodpoví, budou 4 lidé mimo redakci/)
      }
      for (let name of WARNED) {
        let { id } = await roundOf(name)
        await browser.post(`/newsroom/activity/${id}/confirm`, {}, '/newsroom/activity')
      }
      assert.doesNotMatch(await activityPage(browser, '/newsroom'), /Pokud neodpoví/)
    }))

  it('leads to the page from the „⋯“ of an editor-in-chief who is no administrator', () =>
    withActivityStates(async ({ browser }) => {
      let html = await activityPage(browser, '/newsroom?q=nikdo')
      let menu = /<summary[\s\S]*?<\/details>/.exec(html)?.[0] ?? ''
      assert.match(menu, /href="\/newsroom\/activity"[^>]*>Zobrazit, kdo pokračuje/)
      assert.doesNotMatch(html, /Spravovat role/)
    }))
})
