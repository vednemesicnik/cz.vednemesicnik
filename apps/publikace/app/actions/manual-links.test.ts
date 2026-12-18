import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createLinkStore } from '../data/links.server.ts'
import { connectDriveAccount, createTestApp, seedAdmin } from '../test-app.server.ts'

const MARIE = 'marie@vednemesicnik.test'

describe('the way to the manual (30a, 30b)', () => {
  it('ends the sign-in with the page foot to the whole manual', async () => {
    let app = await createTestApp()
    try {
      let html = await (await app.browser().get('/sign-in')).text()
      assert.match(html, /<footer data-page-foot="" [^>]*><a href="\/manual" [^>]*>Manuál/)
    } finally {
      await app.close()
    }
  })

  it('puts Manuál under Odhlásit se in the panel, in the column and the menu', async () => {
    let app = await createTestApp()
    try {
      await seedAdmin(app, MARIE)
      let editor = app.browser()
      await editor.signInAs(MARIE, 'Marie Horáková')
      let html = await (await editor.get('/')).text()
      let rows = html.match(/Odhlásit se<\/button><\/form><a data-panel-manual="" href="\/manual"/g)
      assert.equal(rows?.length, 2)
    } finally {
      await app.close()
    }
  })

  it('leaves the newsroom’s link page without a foot, since its readers have no chapter', async () => {
    let app = await createTestApp()
    try {
      await seedAdmin(app, MARIE)
      await connectDriveAccount(app)
      let editor = app.browser()
      await editor.signInAs(MARIE, 'Marie Horáková')
      let created = await editor.post('/issues/new', { name: 'VDM_2026_5' }, '/issues/new')
      assert.equal(created.status, 303)
      let rows = (await app.database.exec({ text: 'SELECT id FROM issues', values: [] } as never))
        .rows
      let link = await createLinkStore(app.database).articleLinkOf(String(rows?.[0]?.['id']))
      assert.ok(link !== null)

      let page = await app.browser().get(`/l/${link.key}/article`)
      assert.equal(page.status, 200)
      let html = await page.text()
      assert.doesNotMatch(html, /data-page-foot|href="\/manual/)
    } finally {
      await app.close()
    }
  })
})
