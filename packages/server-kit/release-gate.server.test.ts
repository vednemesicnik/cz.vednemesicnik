import * as assert from './assert.ts'
import { describe, it } from 'remix/test'

import { releaseGate } from './release-gate.server.ts'

async function ask(mode: string | undefined): Promise<Response> {
  let answer = releaseGate({ NODE_ENV: mode }, async () => new Response('the app'))
  return answer(new Request('http://127.0.0.1/favicon.svg'))
}

describe('the gate of an app before its first version', () => {
  it('answers a bare 404 in production, an unset NODE_ENV included', async () => {
    for (let mode of ['production', undefined]) {
      let response = await ask(mode)
      assert.equal(response.status, 404)
      assert.equal(await response.text(), 'Not Found')
    }
  })

  it('lets everything through outside it', async () => {
    for (let mode of ['development', 'test']) {
      assert.equal(await (await ask(mode)).text(), 'the app')
    }
  })
})
