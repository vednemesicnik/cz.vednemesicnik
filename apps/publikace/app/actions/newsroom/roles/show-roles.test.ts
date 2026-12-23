import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { describe, it } from 'remix/test'

import { rosterPeople, rosterRoles } from '../../../data/schema.generated.ts'
import { ROLES_PAGE, withRoles } from './roles-test-setting.ts'

/** The rows' texts, each with its tags as spaces. */
function rowsOf(html: string): string[] {
  let list = /<ol[^>]*>(.*?)<\/ol>/s.exec(html)?.[1] ?? ''
  return list
    .split(/<li[^>]*id="role-/)
    .slice(1)
    .map((row) => row.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' '))
}

describe('GET /newsroom/roles', () => {
  it('lists the roles in the web’s order with their headings and who has them', () =>
    withRoles(async ({ page }) => {
      let rows = rowsOf(await page())
      assert.equal(rows.length, 8)
      assert.match(rows[0]!, /Šéfredaktorka\/šéfredaktor Na webu: Šéfredakce 1 v redakci/)
      assert.match(rows[1]!, /Redaktorka\/redaktor Na webu: Redakce 3 v redakci 2 mimo redakci/)
      assert.match(rows[7]!, /Poradkyně\/poradce Na webu není · označení „Radí nám“ nikdo ji nemá/)
      assert.doesNotMatch(rows[0]!, /mimo redakci/)
    }))

  it('leads from the counts to those people', () =>
    withRoles(async ({ browser, page }) => {
      let links = [...(await page()).matchAll(/href="(\/newsroom\?[^"]*)"/g)]
        .map(([, href]) => href!.replaceAll('&amp;', '&'))
        .filter((href) => href.includes('Redaktorka'))
      assert.equal(links.length, 2)
      assert.match(await textOf(browser.get(links[0]!)), /Eva Adamová/)
      let former = await textOf(browser.get(links[1]!))
      assert.match(former, /Barbora Šimková/)
      assert.doesNotMatch(former, /Jan Říha/)
    }))

  it('starts with the first role when there is none', () =>
    withRoles(async ({ app, page }) => {
      await app.database.query(rosterPeople).delete()
      await app.database.query(rosterRoles).delete()
      let html = await page()
      assert.match(html, /Žádná role tu není/)
      assert.equal(html.match(/href="\/newsroom\/roles\/new"/g)?.length, 1)
      assert.doesNotMatch(html, /Seznam rolí/)
    }))

  it('offers Seřadit from two roles on', () =>
    withRoles(async ({ app, page, role, roles, roster }) => {
      assert.match(await page(), /href="\/newsroom\/roles\?order=roles"[^>]*>Seřadit</)
      await app.database.query(rosterPeople).delete()
      let { id } = await role('Redaktorka/redaktor')
      for (let other of await roster.listRoles()) if (other.id !== id) await roles.remove(other.id)
      assert.doesNotMatch(await page(), /Seřadit/)
    }))

  it('is an administrator’s, on every address', () =>
    withRoles(async ({ browser, editor, role, roster }) => {
      let { id, name, webLabel } = await role('Poradkyně/poradce')
      assert.match(await textOf(browser.get('/newsroom')), /Spravovat role/)
      assert.doesNotMatch(await textOf(editor.get('/newsroom')), /Spravovat role/)

      let dialogs = ['/new', `/${id}/edit`, `/${id}/remove`].map((path) => ROLES_PAGE + path)
      for (let path of [ROLES_PAGE, `${ROLES_PAGE}?order=roles`, ...dialogs]) {
        assert.equal((await editor.get(path)).status, 403)
      }
      let before = await roster.listRoles()
      for (let path of dialogs) {
        let answer = await editor.post(
          path,
          { name: 'Zvukařka/zvukař', seenName: name, seenWebLabel: webLabel, webLabel: 'Zvuk' },
          '/newsroom',
        )
        assert.equal(answer.headers.get('Location'), '/newsroom')
      }
      assert.deepEqual(await roster.listRoles(), before)
    }))
})
