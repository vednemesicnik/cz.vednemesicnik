import { describe, it, type TestContext } from 'remix/test'

import type { AccountToken } from '../app-account/access-token.server.ts'
import * as assert from '../assert.ts'
import { createGoogleCall, createLogFailure } from './google-call.server.ts'

const ADDRESS = new URL('https://www.googleapis.com/drive/v3/files?q=somebody')

type Token = Awaited<ReturnType<AccountToken['token']>>

function callWith(
  answer: () => Promise<Response> | Response,
  token: Token = { accessToken: 'token', ok: true } as Token,
) {
  let requests: { init: RequestInit | undefined; url: string }[] = []
  let account = {
    fetch: async (url: URL, init?: RequestInit) => {
      requests.push({ init, url: String(url) })
      return answer()
    },
    token: async () => token,
  } as unknown as AccountToken
  let call = createGoogleCall({ account, logFailure: createLogFailure('test', () => {}) })
  return { call, requests }
}

function errorLines(testContext: TestContext): string[] {
  let lines: string[] = []
  testContext.mock.method(console, 'error', (line: unknown) => lines.push(String(line)))
  return lines
}

describe('createGoogleCall', () => {
  it('sends JSON as the account and answers with the parsed body', async () => {
    let { call, requests } = callWith(() => Response.json({ id: 'a' }))

    let reply = await call('a write', {
      body: { name: 'b' },
      method: 'POST',
      signal: AbortSignal.timeout(1000),
      url: ADDRESS,
    })

    assert.equal(reply.status, 'answered')
    assert.deepEqual(reply.status === 'answered' ? reply.body : null, { id: 'a' })
    let headers = new Headers(requests[0]?.init?.headers)
    assert.equal(headers.get('Authorization'), 'Bearer token')
    assert.equal(headers.get('Content-Type'), 'application/json')
    assert.equal(requests[0]?.init?.body, '{"name":"b"}')
  })

  it('sends a file as it is and answers with where its upload continues', async () => {
    let next = 'https://www.googleapis.com/upload/drive/v3/files?upload_id=1'
    let { call, requests } = callWith(
      () => new Response(null, { headers: { Location: next }, status: 200 }),
    )
    let bytes = new Uint8Array([1, 2, 3])

    let reply = await call('an upload', {
      body: bytes,
      headers: { 'Content-Type': 'image/png' },
      method: 'PUT',
      signal: AbortSignal.timeout(1000),
      url: ADDRESS,
    })

    assert.equal(reply.status === 'answered' ? reply.location : null, next)
    assert.equal(requests[0]?.init?.body, bytes)
    assert.equal(new Headers(requests[0]?.init?.headers).get('Content-Type'), 'image/png')
  })

  it('tells the app’s own fault from being asked too often', async () => {
    let refusal = (error: object) => () => Response.json({ error }, { status: 403 })
    let ask = async (error: object) => {
      let reply = await callWith(refusal(error)).call('a read', {
        signal: AbortSignal.timeout(1000),
        url: ADDRESS,
      })
      assert.equal(reply.status, 'answered')
      return reply.status === 'answered' ? [reply.isOwnFault, reply.isBusy, reply.reason] : []
    }

    assert.deepEqual(await ask({ details: [{ reason: 'SERVICE_DISABLED' }] }), [
      true,
      false,
      'SERVICE_DISABLED',
    ])
    assert.deepEqual(await ask({ errors: [{ reason: 'rateLimitExceeded' }] }), [
      false,
      true,
      'rateLimitExceeded',
    ])
    assert.deepEqual(await ask({ message: 'somebody' }), [false, false, null])
  })

  it('tells nothing sent from no answer, and logs no address', async (testContext) => {
    let lines = errorLines(testContext)
    let request = { signal: AbortSignal.timeout(1000), url: ADDRESS }
    let lost = callWith(() => Promise.reject(new Error('reset')))
    assert.deepEqual(await lost.call('a write', request), { status: 'no-answer' })

    let unavailable = callWith(() => Response.json({}), {
      ok: false,
      reason: 'unavailable',
    } as Token)
    assert.deepEqual(await unavailable.call('a write', request), { status: 'not-sent' })
    assert.equal(unavailable.requests.length, 0)

    let ended = { ...request, signal: AbortSignal.abort() }
    assert.deepEqual(await lost.call('a write', ended), { status: 'not-sent' })
    assert.deepEqual(lines, ['[test] Google did not answer a write'])
  })
})
