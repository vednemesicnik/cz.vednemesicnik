import * as assert from '../assert.ts'
import { describe, it } from 'remix/test'

import { fakeAddress, fakeHandler } from './fake-server.server.ts'

describe('the address of an app’s fake', () => {
  it('listens on 127.0.0.1 alone and names that origin', () => {
    assert.deepEqual(fakeAddress({}, 44210), {
      hostname: '127.0.0.1',
      origin: 'http://127.0.0.1:44210',
      port: 44210,
    })
    assert.equal(fakeAddress({ PORT: '5000' }, 44210).origin, 'http://127.0.0.1:5000')
  })
})

describe('the handler of an app’s fake', () => {
  it('answers an error with a 500, logs it, and still runs what follows a request', async (testContext) => {
    let logged: unknown[] = []
    testContext.mock.method(console, 'error', (error: unknown) => logged.push(error))
    let after = 0
    let handler = fakeHandler(
      () => Promise.reject(new Error('the page broke')),
      () => (after += 1),
    )

    let response = await handler(new Request('http://127.0.0.1/'))

    assert.equal(response.status, 500)
    assert.deepEqual(logged.map(String), ['Error: the page broke'])
    assert.equal(after, 1)
  })

  it('logs nothing for a request the browser gave up on', async (testContext) => {
    let logged: unknown[] = []
    testContext.mock.method(console, 'error', (error: unknown) => logged.push(error))
    let controller = new AbortController()
    controller.abort()
    let handler = fakeHandler((request) => Promise.reject(request.signal.reason))

    let response = await handler(new Request('http://127.0.0.1/', { signal: controller.signal }))

    assert.equal(response.status, 500)
    assert.deepEqual(logged, [])
  })
})
