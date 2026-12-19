import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, afterEach, before, describe, it } from 'remix/test'

import { routes } from '../routes.ts'
import { JANA, startTestApp, type TestApp, textOf } from '../test-app.server.ts'

let testApp: TestApp

describe('the silent sign-in', () => {
  before(async () => {
    testApp = await startTestApp('silent')
  })

  afterEach(() => {
    testApp.google.answerSilentlyAs('login_required')
  })

  after(async () => {
    await testApp.close()
  })

  it('lets in the account Google holds, without the sign-in page', async () => {
    testApp.google.answerAs(JANA)
    testApp.google.answerSilentlyAs('account')

    let { path, response } = await testApp.browser().follow(routes.home.href())
    assert.equal(path, routes.home.href())
    assert.match(await textOf(response), /Jana Nováková/)
  })

  it('shows the sign-in page without a message when Google holds no account, once a visit', async () => {
    let browser = testApp.browser()

    let { path, response } = await browser.follow(routes.home.href())
    assert.equal(path, `${routes.signIn.href()}?${new URLSearchParams({ redirectTo: '/' })}`)
    assert.equal(response.status, 200)

    testApp.google.answerSilentlyAs('account')
    let again = await browser.follow(routes.home.href())
    assert.equal(again.path, path)
  })

  it('signs nobody back in after a sign-out', async () => {
    let browser = testApp.browser()
    await browser.signIn(JANA)
    let token = await browser.csrfToken(routes.home.href())
    await browser.post(routes.signOut.href(), { _csrf: token })
    testApp.google.answerSilentlyAs('account')

    let { path } = await browser.follow(routes.home.href())
    assert.equal(path, `${routes.signIn.href()}?${new URLSearchParams({ redirectTo: '/' })}`)
  })
})
