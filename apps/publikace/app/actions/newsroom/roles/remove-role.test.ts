import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { describe, it } from 'remix/test'

import { rosterPeople } from '../../../data/schema.generated.ts'
import { now } from '../../../domain/time.ts'
import { ROLES_PAGE, withRoles } from './roles-test-setting.ts'

const UNUSED = 'Poradkyně/poradce'
const MARIE = { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' }

describe('/newsroom/roles/:id/remove', () => {
  it('asks first and then removes a role nobody has', () =>
    withRoles(async ({ browser, page, role, roster }) => {
      let { id } = await role(UNUSED)
      let path = `${ROLES_PAGE}/${id}/remove`
      let html = await textOf(browser.get(path))
      assert.match(html, /Odebrat roli\?/)
      assert.doesNotMatch(html, /předem vybraná/)
      assert.equal((await roster.listRoles()).length, 8)

      let answer = await browser.post(path, {}, path)
      assert.equal(answer.headers.get('Location'), ROLES_PAGE)
      html = await page()
      assert.match(html, /Role Poradkyně\/poradce byla odebrána\./)
      assert.match(html, /<h2 [^>]*autofocus/)
      assert.equal((await roster.listRoles()).length, 7)

      assert.equal((await browser.post(path, {}, ROLES_PAGE)).status, 303)
      assert.match(await page(), /Role už v seznamu není\./)
    }))

  it('says what the last role takes with it, and leaves focus on the page’s heading', () =>
    withRoles(async ({ app, browser, page, role, roles, roster }) => {
      await app.database.query(rosterPeople).delete()
      let { id } = await role('Redaktorka/redaktor')
      for (let other of await roster.listRoles()) if (other.id !== id) await roles.remove(other.id)
      let path = `${ROLES_PAGE}/${id}/remove`
      let html = await textOf(browser.get(path))
      assert.match(html, /nebude předem vybraná žádná role\./)
      assert.match(html, /Je to poslední role\./)
      await browser.post(path, {}, path)
      assert.match(await page(), /<h1 [^>]*autofocus/)
    }))

  it('says who has the role, in and outside the newsroom, and offers no removal', () =>
    withRoles(async ({ browser, role }) => {
      let { id } = await role('Grafička/grafik')
      let html = await textOf(browser.get(`${ROLES_PAGE}/${id}/remove`))
      assert.match(html, /Roli zatím nejde odebrat/)
      assert.match(html, /V redakci 1.*Tereza Malá.*Mimo redakci 1.*Vojtěch Holub/s)
      assert.match(html, /Nejdřív těmto lidem změňte roli v soupisce\./)
      assert.doesNotMatch(html, /<form[^>]*\/remove"/)
    }))

  it('keeps a role somebody got since the question, and says so', () =>
    withRoles(async ({ browser, role, roster }) => {
      let { id } = await role(UNUSED)
      let path = `${ROLES_PAGE}/${id}/remove`
      await browser.get(path)
      let added = await roster.add({
        at: now(),
        by: MARIE,
        person: { emails: [], joinedOn: null, name: 'Alena Bílá', roleIds: [id] },
      })
      assert.equal(added.kind, 'added')

      let answer = await browser.post(path, {}, path)
      assert.equal(answer.status, 409)
      let html = await textOf(answer)
      assert.match(html, /Roli mezitím někdo dostal, takže se neodebrala\./)
      assert.match(html, /V redakci 1.*Alena Bílá/s)
      assert.equal((await role(UNUSED)).id, id)
    }))
})
