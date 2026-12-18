import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createTestApp, seedAdmin } from '../test-app.server.ts'

const MARIE = 'marie@vednemesicnik.test'

describe('the way to the manual (30a)', () => {
  it('leaves the sign-in without the manual, a single step that explains itself', async () => {
    let app = await createTestApp()
    try {
      let html = await (await app.browser().get('/sign-in')).text()
      assert.doesNotMatch(html, /href="\/manual/)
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
})
