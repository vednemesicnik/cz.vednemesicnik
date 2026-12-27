import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { describe, it } from 'remix/test'

import { ROLES_PAGE, withRoles } from './roles-test-setting.ts'

const FORM = `${ROLES_PAGE}/new`

describe('/newsroom/roles/new', () => {
  it('puts the role last and leads to its row', () =>
    withRoles(async ({ browser, page, roster }) => {
      let fields = { name: ' Zvukařka/zvukař ', webLabel: 'Zvuk' }
      let answer = await browser.post(FORM, fields, FORM)
      let added = (await roster.listRoles()).at(-1)
      assert.equal(added?.name, 'Zvukařka/zvukař')
      assert.equal(answer.headers.get('Location'), `${ROLES_PAGE}#role-${added?.id}`)

      let html = await page()
      assert.match(html, /Role Zvukařka\/zvukař je na konci seznamu\./)
      assert.match(html, new RegExp(`<li autofocus[^>]*data-changed[^>]*id="role-${added?.id}"`))
      assert.doesNotMatch(await page(), /<li[^>]*data-changed/)
    }))

  it('keeps what was typed beside the errors', () =>
    withRoles(async ({ browser, roster }) => {
      let answer = await browser.post(FORM, { name: '', webLabel: 'Zvuk' }, FORM)
      assert.equal(answer.status, 400)
      let html = await textOf(answer)
      assert.match(html, /Vyplňte název role\./)
      assert.match(html, /value="Zvuk"/)
      assert.equal((await roster.listRoles()).length, 8)
    }))

  it('takes no name the list has, whatever its case and diacritics', () =>
    withRoles(async ({ browser, roster }) => {
      let fields = { name: 'KOREKTORKA/korektor', webLabel: 'Korektury' }
      let answer = await browser.post(FORM, fields, FORM)
      assert.equal(answer.status, 400)
      assert.match(
        await textOf(answer),
        /Zvolte jiný název\. Role Korektorka\/korektor už v seznamu je\./,
      )
      assert.equal((await roster.listRoles()).length, 8)
    }))
})
