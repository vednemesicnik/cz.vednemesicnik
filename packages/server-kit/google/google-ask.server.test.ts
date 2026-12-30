import { describe, it, type TestContext } from 'remix/test'

import type { AccessToken, AccountToken } from '../app-account/access-token.server.ts'
import * as assert from '../assert.ts'
import { createGoogleAsk } from './google-ask.server.ts'

const ADDRESS = new URL('https://sheets.googleapis.com/v4/spreadsheets/a-sheet')

function askWith(
  testContext: TestContext,
  answer: () => Response,
  token: AccessToken = { accessToken: 'token', ok: true } as AccessToken,
) {
  let lines: string[] = []
  testContext.mock.method(console, 'error', (line: unknown) => lines.push(String(line)))
  let reported: string[] = []
  let { ask } = createGoogleAsk({
    account: { fetch: async () => answer(), token: async () => token } as AccountToken,
    area: 'sheet',
    reportError: (error, area) => reported.push(`${area}: ${(error as Error).message}`),
  })
  let look = (options?: { accepted?: readonly number[] }) =>
    ask('a look', { signal: AbortSignal.timeout(1000), url: ADDRESS }, options)
  return { lines, look, reported }
}

describe('createGoogleAsk', () => {
  it('answers with what Google said', async (testContext) => {
    let { look } = askWith(testContext, () => Response.json({ sheets: [] }))
    assert.deepEqual(await look(), {
      status: 'ok',
      value: { body: { sheets: [] }, code: 200, location: null },
    })
  })

  it('takes an accepted status for an answer', async (testContext) => {
    let { lines, look } = askWith(testContext, () => new Response(null, { status: 404 }))
    assert.equal((await look({ accepted: [404] })).status, 'ok')
    assert.deepEqual(lines, [])
  })

  it('reports a refusal somebody has to mend, and only logs one that passes by itself', async (testContext) => {
    for (let [code, status, isReported] of [
      [403, 'refused', true],
      [429, 'refused', false],
      [503, 'unanswered', false],
    ] as const) {
      let { lines, look, reported } = askWith(
        testContext,
        () => new Response('{}', { status: code }),
      )
      assert.deepEqual(await look(), { status })
      assert.deepEqual(lines, [`[sheet] Google answered a look with HTTP ${code}`])
      assert.equal(reported.length, isReported ? 1 : 0, String(code))
    }
  })

  it('sends nothing without a connected account', async (testContext) => {
    let { look } = askWith(testContext, () => assert.fail('nothing is sent'), {
      ok: false,
      reason: 'not-connected',
    } as AccessToken)
    assert.deepEqual(await look(), { status: 'no-account' })
  })
})
