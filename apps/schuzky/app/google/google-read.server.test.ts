import type { AccountToken } from '@vednemesicnik/server-kit/app-account/access-token.server.ts'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it, type TestContext } from 'remix/test'

import { createGoogleRead } from './google-read.server.ts'

const URL_ASKED = new URL('https://www.googleapis.com/calendar/v3/users/me/calendarList')

const TOKEN = { accessToken: 'token', expiresAt: Temporal.Now.instant(), ok: true } as const

/** An error as the Calendar API writes it. */
function calendarError(status: number, reason: string): Response {
  return Response.json(
    { error: { code: status, errors: [{ domain: 'global', message: 'secret', reason }] } },
    { status },
  )
}

function start(testContext: TestContext, account: Partial<AccountToken>) {
  let lines: string[] = []
  let reported: string[] = []
  testContext.mock.method(console, 'error', (line: unknown) => lines.push(String(line)))
  let read = createGoogleRead({
    account: { fetch: async () => Response.json({}), token: async () => TOKEN, ...account },
    area: 'calendar',
    reportError: (error, area) =>
      reported.push(`${area}: ${error instanceof Error ? error.message : ''}`),
  })
  return { lines, read, reported }
}

describe('createGoogleRead', () => {
  it("tells the Calendar API's busy, its own trouble and a refusal apart", async (testContext) => {
    let answer = calendarError(403, 'rateLimitExceeded')
    let { lines, read, reported } = start(testContext, { fetch: async () => answer })
    let ask = () => read('the list of calendars', URL_ASKED, AbortSignal.timeout(1_000))

    assert.deepEqual(await ask(), { status: 'unavailable' })
    answer = calendarError(429, 'rateLimitExceeded')
    assert.deepEqual(await ask(), { status: 'unavailable' })
    answer = Response.json(
      { error: { code: 403, details: [{ reason: 'RATE_LIMIT_EXCEEDED' }] } },
      { status: 403 },
    )
    assert.deepEqual(await ask(), { status: 'unavailable' })
    assert.deepEqual(reported, [])

    answer = calendarError(403, 'accessNotConfigured')
    assert.deepEqual(await ask(), { status: 'unavailable' })
    assert.deepEqual(reported, [
      'calendar: Google answered the list of calendars with HTTP 403 accessNotConfigured',
    ])

    answer = calendarError(403, 'forbidden')
    assert.deepEqual(await ask(), { status: 'hidden' })
    answer = calendarError(404, 'notFound')
    assert.deepEqual(await ask(), { status: 'hidden' })
    assert.equal(lines.at(-1), '[calendar] Google hid the list of calendars: notFound')
    assert.doesNotMatch(lines.join('\n'), /secret/)
  })

  it('waits for a token no longer than the caller does', async (testContext) => {
    let isAsked = false
    let { lines, read } = start(testContext, {
      async fetch() {
        isAsked = true
        return Response.json({})
      },
      token: () => new Promise((resolve) => setTimeout(() => resolve(TOKEN), 500)),
    })
    let answer = await read('the list of calendars', URL_ASKED, AbortSignal.timeout(20))
    assert.deepEqual(answer, { status: 'unavailable' })
    assert.equal(isAsked, false)
    assert.equal(lines.at(-1), '[calendar] Google gave no token in time for the list of calendars')
  })
})
