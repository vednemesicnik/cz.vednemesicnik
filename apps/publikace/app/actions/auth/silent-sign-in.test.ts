import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createTestApp, seedAdmin } from '../../test-app.server.ts'

function locationOf(response: Response): URL {
  return new URL(response.headers.get('Location') ?? '', 'http://localhost')
}

describe('the silent sign-in', () => {
  it('asks Google without its chooser, with the domain, once a visit', async () => {
    let app = await createTestApp()
    try {
      let browser = app.browser()
      let refused = await browser.get('/settings')
      let start = await browser.get(refused.headers.get('Location') ?? '')
      let google = locationOf(start)

      assert.equal(google.host, 'accounts.google.com')
      assert.equal(google.searchParams.get('prompt'), 'none')
      assert.equal(google.searchParams.get('hd'), 'vednemesicnik.test')
      assert.equal(browser.cookie('publikace_choose_account') !== undefined, true)

      let again = await browser.get(refused.headers.get('Location') ?? '')
      assert.equal(again.headers.get('Location'), '/sign-in?redirectTo=%2Fsettings')
    } finally {
      await app.close()
    }
  })

  it('ends on the sign-in page without a message when Google holds no account', async () => {
    let app = await createTestApp()
    try {
      let browser = app.browser()
      let start = await browser.get('/sign-in/google?silent=1&redirectTo=%2Fsettings')
      let state = locationOf(start).searchParams.get('state') ?? ''

      let back = await browser.get(
        `/sign-in/google/callback?${new URLSearchParams({ error: 'login_required', state })}`,
      )
      assert.equal(back.headers.get('Location'), '/sign-in?redirectTo=%2Fsettings')
    } finally {
      await app.close()
    }
  })

  it('is not made after a sign-out', async () => {
    let app = await createTestApp()
    try {
      await seedAdmin(app, 'marie@vednemesicnik.test')
      let browser = app.browser()
      await browser.signInAs('marie@vednemesicnik.test')
      await browser.post('/sign-out', {}, '/')

      let refused = await browser.get('/settings')
      let start = await browser.get(refused.headers.get('Location') ?? '')
      assert.equal(start.headers.get('Location'), '/sign-in?redirectTo=%2Fsettings')
    } finally {
      await app.close()
    }
  })
})
