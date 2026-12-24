import { createHmac } from 'node:crypto'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  createReplyCheck,
  type ReplyCheckAnswer,
  type ReplyCheckItem,
  type ReplyCheckResult,
  replyCheckUnavailable,
} from './reply-check.server.ts'

const NOW = Temporal.Instant.from('2026-12-23T09:10:00Z')
const ENDPOINT = { secret: 'test-secret', url: 'https://script.test/reply-check/exec' }
/** A text of somebody's mail, which no error may carry. */
const PRIVATE = 'Bydlím v Dlouhé 5'

function item(key: string): ReplyCheckItem {
  return {
    expectedReply: 'Souhlasím',
    key,
    sender: 'klara.simkova@external.test',
    subjectContains: ['Volby'],
    subjectPrefix: 'Žádost',
    subjectTag: 'VDM-1',
  }
}

function given(key: string, changes: Record<string, unknown> = {}) {
  let message = {
    body: '<p>Souhlasím</p>',
    date: '2026-12-22T06:12:00.000Z',
    from: 'klara.simkova@external.test',
    id: 'm-2',
    plainBody: 'Souhlasím',
    subject: 'Re: Žádost',
    to: 'publikace@vednemesicnik.test',
  }
  return {
    key,
    messages: [{ ...message, date: '2026-12-21T06:12:00.000Z', id: 'm-1' }, message],
    replyMessageId: 'm-2',
    replyText: 'Souhlasím',
    state: 'reply_matches',
    threadId: 't-1',
    ...changes,
  }
}

function ask(
  keys: string[],
  answer: () => Promise<Response> | Response,
  signal = new AbortController().signal,
): Promise<ReplyCheckAnswer> {
  let check = createReplyCheck(ENDPOINT, { fetch: async () => answer(), now: () => NOW })
  return check.ask(keys.map(item), signal)
}

/** The state the checker's one result reads as. */
async function stateOf(result: unknown): Promise<ReplyCheckResult['state'] | undefined> {
  let answer = await ask(['a'], () => Response.json({ ok: true, results: [result] }))
  return answer.ok ? answer.results.get('a')?.state : undefined
}

describe('the reply checker’s client', () => {
  it('asks in an envelope signed over the exact payload', async () => {
    let sent: { body: string; url: string }[] = []
    let check = createReplyCheck(ENDPOINT, {
      fetch: async (url, init) => {
        sent.push({ body: String(init?.body), url: String(url) })
        return Response.json({ ok: true, results: [] })
      },
      now: () => NOW,
    })
    await check.ask([item('a')], new AbortController().signal)
    assert.equal(sent.length, 1)
    assert.equal(sent[0]?.url, ENDPOINT.url)
    let { payload, signature, timestamp } = JSON.parse(sent[0]?.body ?? '') as {
      payload: string
      signature: string
      timestamp: number
    }
    assert.equal(timestamp, NOW.epochMilliseconds / 1000)
    assert.deepEqual(JSON.parse(payload), { items: [item('a')], op: 'check' })
    let expected = createHmac('sha256', ENDPOINT.secret).update(`${timestamp}.${payload}`)
    assert.equal(signature, expected.digest('hex'))
  })

  it('reads a reply with its whole conversation, and no reply', async () => {
    let answer = await ask(['a', 'b'], () =>
      Response.json({ ok: true, results: [{ key: 'b', state: 'no_reply' }, given('a')] }),
    )
    assert.ok(answer.ok)
    assert.deepEqual(answer.results.get('b'), { state: 'no_reply' })
    let reply = answer.results.get('a')
    assert.ok(reply !== undefined && 'reply' in reply)
    assert.equal(reply.state, 'reply_matches')
    assert.deepEqual(reply.reply, {
      messageId: 'm-2',
      receivedAt: Temporal.Instant.from('2026-12-22T06:12:00Z'),
      text: 'Souhlasím',
      threadId: 't-1',
    })
    assert.deepEqual(
      reply.messages.map(({ id }) => id),
      ['m-1', 'm-2'],
    )
  })

  it('never takes a request it was told nothing certain about for one without a reply', async () => {
    let answer = await ask(['missing', 'twice'], () =>
      Response.json({
        ok: true,
        results: [
          { key: 'twice', state: 'no_reply' },
          { key: 'twice', state: 'no_reply' },
          { key: 'foreign', state: 'no_reply' },
        ],
      }),
    )
    assert.ok(answer.ok)
    assert.deepEqual(
      [...answer.results],
      [
        ['missing', { state: 'failed' }],
        ['twice', { state: 'failed' }],
      ],
    )
  })

  it('reads a result that is not whole as failed', async () => {
    assert.equal(await stateOf(given('a')), 'reply_matches')
    let broken = [
      { key: 'a', state: 'failed' },
      { key: 'a', state: 'maybe' },
      { key: 'a' },
      given('a', { messages: undefined }),
      given('a', { messages: [{ id: 'm-2' }] }),
      given('a', { replyMessageId: 'm-9' }),
      given('a', { replyText: 5 }),
      given('a', { threadId: '' }),
    ]
    for (let result of broken) assert.equal(await stateOf(result), 'failed', JSON.stringify(result))
  })

  it('says why a question failed in its own words, never the mail’s', async () => {
    let cases: [string, () => Promise<Response> | Response][] = [
      ['unauthorized', () => Response.json({ error: 'unauthorized', ok: false })],
      ['unknown', () => Response.json({ error: PRIVATE, ok: false })],
      ['HTTP 500', () => new Response(PRIVATE, { status: 500 })],
      [
        'the answer was cut short or not in the expected shape',
        () => new Response(`{"ok":true,"results":[{"replyText":"${PRIVATE}`),
      ],
      [
        'the answer was cut short or not in the expected shape',
        () => Response.json({ ok: true, results: PRIVATE }),
      ],
      ['unreachable', () => Promise.reject(new TypeError(PRIVATE))],
    ]
    for (let [error, answer] of cases)
      assert.deepEqual(await ask(['a'], answer), { error, ok: false })
  })

  it('stops reading an answer larger than it can hold', async () => {
    let chunk = new Uint8Array(1024 * 1024)
    let read = 0
    let endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        read += 1
        controller.enqueue(chunk)
      },
    })
    assert.deepEqual(await ask(['a'], () => new Response(endless)), {
      error: 'the answer is too long',
      ok: false,
    })
    assert.ok(read < 40, `${read} MB were read`)
  })

  it('keeps one conversation too long to hold from the others alone', async () => {
    let asked: string[][] = []
    let check = createReplyCheck(ENDPOINT, {
      random: () => 0,
      fetch: async (_url, init) => {
        let { payload } = JSON.parse(String(init?.body)) as { payload: string }
        let keys = (JSON.parse(payload) as { items: ReplyCheckItem[] }).items.map(({ key }) => key)
        asked.push(keys)
        if (keys.includes('huge')) return new Response(new Uint8Array(33 * 1024 * 1024))
        return Response.json({ ok: true, results: keys.map((key) => given(key)) })
      },
    })
    let answer = await check.ask(['a', 'huge', 'b', 'c'].map(item), new AbortController().signal)
    assert.ok(answer.ok)
    assert.deepEqual(
      [...answer.results].map(([key, { state }]) => [key, state]),
      [
        ['a', 'reply_matches'],
        ['huge', 'failed'],
        ['b', 'reply_matches'],
        ['c', 'reply_matches'],
      ],
    )
    assert.deepEqual(asked, [['a', 'huge', 'b', 'c'], ['a', 'huge'], ['b', 'c'], ['a'], ['huge']])
  })

  it('asks in another order each time, so that no item is left out of every run', async () => {
    let places = [0.9, 0.1, 0.5]
    let asked: string[] = []
    let check = createReplyCheck(ENDPOINT, {
      fetch: async (_url, init) => {
        let { payload } = JSON.parse(String(init?.body)) as { payload: string }
        asked = (JSON.parse(payload) as { items: ReplyCheckItem[] }).items.map(({ key }) => key)
        return Response.json({ ok: true, results: [] })
      },
      random: () => places.shift() ?? 0,
    })
    await check.ask(['a', 'b', 'c'].map(item), new AbortController().signal)
    assert.deepEqual(asked, ['b', 'c', 'a'])
  })

  it('holds no more of several answers than of one, and asks a bounded number of times', async () => {
    let asked = 0
    let check = createReplyCheck(ENDPOINT, {
      random: () => 0,
      fetch: async (_url, init) => {
        asked += 1
        let { payload } = JSON.parse(String(init?.body)) as { payload: string }
        let keys = (JSON.parse(payload) as { items: ReplyCheckItem[] }).items.map(({ key }) => key)
        if (keys.length > 1) return new Response(new Uint8Array(33 * 1024 * 1024))
        let replyText = 'x'.repeat(12 * 1024 * 1024)
        return Response.json({ ok: true, results: keys.map((key) => given(key, { replyText })) })
      },
    })
    let few = await check.ask(['a', 'b', 'c', 'd'].map(item), new AbortController().signal)
    assert.ok(few.ok)
    assert.deepEqual(
      [...few.results.values()].map(({ state }) => state),
      ['reply_matches', 'reply_matches', 'failed', 'failed'],
    )

    asked = 0
    let many = Array.from({ length: 100 }, (_, index) => item(`k${index}`))
    let answer = await check.ask(many, new AbortController().signal)
    assert.deepEqual(answer, { error: 'the answer is too long', ok: false })
    assert.equal(asked, 16)
  })

  it('ends with the run, however long the checker takes', async () => {
    let run = new AbortController()
    let check = createReplyCheck(ENDPOINT, {
      fetch: (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
          run.abort()
        }),
    })
    assert.deepEqual(await check.ask([item('a')], run.signal), {
      error: 'no answer in time',
      ok: false,
    })
  })

  it('names the variables a deployment lacks', async () => {
    let check = replyCheckUnavailable(['GAS_MAIL_REPLY_CHECK_URL'])
    assert.deepEqual(await check.ask([item('a')], new AbortController().signal), {
      error: 'GAS_MAIL_REPLY_CHECK_URL not configured',
      ok: false,
    })
  })
})
