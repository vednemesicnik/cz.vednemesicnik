import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { describe, it } from 'remix/test'

import type { RosterRole } from '../../../domain/roster.ts'
import { ROLES_PAGE, withRoles } from './roles-test-setting.ts'

const PROOFREADER = 'Korektorka/korektor'
const NEW = { name: 'Jazyková redaktorka/redaktor', webLabel: 'Jazyková redakce' }

function pathOf({ id }: RosterRole): string {
  return `${ROLES_PAGE}/${id}/edit`
}

/** What the form sends: the role it showed and what was typed. */
function fieldsOf(shown: RosterRole, typed: { name?: string; webLabel?: string } = {}) {
  let { name, webLabel } = shown
  return { name, seenName: name, seenWebLabel: webLabel, webLabel, ...typed }
}

describe('/newsroom/roles/:id/edit', () => {
  it('renames the role and keeps its people', () =>
    withRoles(async ({ browser, page, role, roster }) => {
      let shown = await role(PROOFREADER)
      let path = pathOf(shown)
      assert.match(await textOf(browser.get(path)), /Roli mají 2 lidé\./)

      let answer = await browser.post(path, fieldsOf(shown, NEW), path)
      assert.equal(answer.headers.get('Location'), `${ROLES_PAGE}#role-${shown.id}`)
      assert.match(await page(), /Uloženo\./)
      let eva = (await roster.listPeople()).find(({ name }) => name === 'Eva Adamová')
      assert.deepEqual(
        eva?.roles.map(({ name }) => name),
        ['Redaktorka/redaktor', NEW.name],
      )
    }))

  it('answers a wrong field and a name another role has in the form', () =>
    withRoles(async ({ browser, role }) => {
      let shown = await role(PROOFREADER)
      let path = pathOf(shown)
      let empty = await browser.post(path, fieldsOf(shown, { webLabel: ' ' }), path)
      assert.equal(empty.status, 400)
      assert.match(await textOf(empty), /Vyplňte označení na webu\./)
      let taken = await browser.post(path, fieldsOf(shown, { name: 'graficka/GRAFIK' }), path)
      assert.equal(taken.status, 400)
      let html = await textOf(taken)
      assert.match(html, /Role Grafička\/grafik už v seznamu je\./)
      assert.match(html, new RegExp(`name="seenName"[^>]*value="${PROOFREADER}"`))
      assert.equal((await role(PROOFREADER)).webLabel, 'Korektura')
    }))

  it('writes nothing over what another administrator changed or removed', () =>
    withRoles(async ({ browser, page, role, roles }) => {
      let shown = await role(PROOFREADER)
      let path = pathOf(shown)
      let theirs = { name: PROOFREADER, webLabel: 'Korektury' }
      await roles.edit({ id: shown.id, role: theirs, seen: shown })
      assert.equal((await browser.post(path, fieldsOf(shown, NEW), path)).status, 303)
      assert.match(await page(), /Označení role Korektorka\/korektor na webu se mezitím změnilo\./)
      assert.equal((await role(PROOFREADER)).webLabel, 'Korektury')

      let unused = await role('Poradkyně/poradce')
      await roles.remove(unused.id)
      await browser.post(pathOf(unused), fieldsOf(unused, NEW), ROLES_PAGE)
      assert.match(await page(), /Role už v seznamu není\. Vaše změny se neuložily\./)
      assert.equal((await browser.get(pathOf(unused))).status, 303)
    }))

  it('answers an address no role can have as one that is not there', () =>
    withRoles(async ({ browser }) => {
      assert.equal((await browser.get(`${ROLES_PAGE}/nothing/edit`)).status, 404)
    }))
})
