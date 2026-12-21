import * as assert from '../assert.ts'
import { describe, it } from 'remix/test'

import { listenPort, stopOnce } from './serve-alone.server.ts'

describe('the port of an app served alone', () => {
  it('is PORT when it is set, and the app’s own otherwise', () => {
    assert.equal(listenPort({ PORT: '5000' }, 44100), 5000)
    assert.equal(listenPort({ PORT: '' }, 44100), 44100)
    assert.equal(listenPort({}, 44100), 44100)
  })
})

describe('the stop of an app served alone', () => {
  it('closes the connections, then the app, then exits, once whichever signal comes', async () => {
    let steps: string[] = []
    let shutdown = stopOnce(
      {
        stop: async (closeActiveConnections) => {
          steps.push(`stop ${closeActiveConnections}`)
        },
      },
      { close: async () => void steps.push('close') },
      (code) => steps.push(`exit ${code}`),
    )

    await Promise.all([shutdown(), shutdown()])

    assert.deepEqual(steps, ['stop true', 'close', 'exit 0'])
  })

  it('still closes the app and exits when the server or the app fails to stop', async (testContext) => {
    let logged: unknown[] = []
    testContext.mock.method(console, 'error', (error: unknown) => logged.push(error))
    let steps: string[] = []
    let shutdown = stopOnce(
      { stop: () => Promise.reject(new Error('the socket hung')) },
      {
        close: async () => {
          steps.push('close')
          throw new Error('the database is busy')
        },
      },
      (code) => steps.push(`exit ${code}`),
    )

    await shutdown()

    assert.deepEqual(steps, ['close', 'exit 0'])
    assert.deepEqual(logged.map(String), ['Error: the socket hung', 'Error: the database is busy'])
  })
})
