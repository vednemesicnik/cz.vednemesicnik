import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, before, describe, it } from 'remix/test'

import { CONTROLS_PATH, createFakeApp, type FakeApp } from './fake-app.server.ts'

let fakeApp: FakeApp

function fetchPath(path: string) {
  return fakeApp.fetch(new Request(new URL(path, 'http://127.0.0.1:44410')))
}

describe('the fake app', () => {
  before(async () => {
    fakeApp = await createFakeApp({
      APP_ORIGIN: 'http://127.0.0.1:44410',
      DATABASE_PATH: './db/never-opened.sqlite',
      NODE_ENV: 'test',
    })
  })

  after(async () => {
    await fakeApp.close()
  })

  it('answers its controls itself', async () => {
    let response = await fetchPath(CONTROLS_PATH)

    assert.equal(response.status, 200)
    assert.match(await response.text(), /Portál on fakes/)
  })

  it('has nothing under its controls but the page itself', async () => {
    let response = await fetchPath(`${CONTROLS_PATH}/anything`)

    assert.equal(response.status, 404)
  })

  it('passes every other path to the app', async () => {
    let response = await fetchPath('/sign-in')

    assert.equal(response.status, 200)
    assert.match(await response.text(), /<title>Přihlášení · Portál<\/title>/)
  })

  it('prints its addresses on the origin it was given', () => {
    assert.deepEqual(fakeApp.addresses(), {
      app: 'http://127.0.0.1:44410/',
      controls: 'http://127.0.0.1:44410/_fake',
    })
  })
})
