import * as assert from 'remix/assert'
import { after, before, describe, it } from 'remix/test'

import { CONTROLS_PATH, createFakeApp, type FakeApp } from './fake-app.server.ts'

let fakeApp: FakeApp

function fetchPath(path: string) {
  return fakeApp.fetch(new Request(new URL(path, 'http://127.0.0.1:44210')))
}

describe('the fake app', () => {
  before(async () => {
    fakeApp = await createFakeApp({
      APP_ORIGIN: 'http://127.0.0.1:44210',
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
    assert.match(await response.text(), /Účty on fakes/)
  })

  it('passes every other path to the app', async () => {
    let response = await fetchPath('/')

    assert.equal(response.status, 200)
    assert.match(await response.text(), /<title>Účty<\/title>/)
  })

  it('prints the addresses on its own origin', () => {
    assert.deepEqual(fakeApp.addresses(), {
      admin: 'http://127.0.0.1:44210/admin',
      app: 'http://127.0.0.1:44210/',
      controls: 'http://127.0.0.1:44210/_fake',
    })
  })
})
