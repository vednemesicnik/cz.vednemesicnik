import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { beforeEach, describe, it } from 'remix/test'

import { hashSuggestionId } from '../domain/comment-news.ts'
import { createDocComments } from './doc-comments.server.ts'
import { createFakeDrive, type FakeDrive } from './fake-drive.server.ts'

const DOC = 'fake-article-doc'
const SINCE = Temporal.Instant.from('2026-12-14T08:00:00Z')
const LATER = SINCE.add({ minutes: 1 })

let drive: FakeDrive

function newsWith(fetch: typeof globalThis.fetch) {
  return createDocComments({ accessToken: 'test-access-token', fetch }).newsOf(DOC, SINCE)
}

describe('createDocComments', () => {
  beforeEach(() => {
    drive = createFakeDrive()
    drive.seedDoc(DOC, 'Noční autobusy', 'fake-folder')
  })

  it('reads every page of the comments and the open suggestions', async () => {
    let ids = ['a', 'b', 'c', 'd'].map((content) => drive.docComments.comment(DOC, content, LATER))
    let old = drive.docComments.comment(DOC, 'starý', SINCE.subtract({ hours: 1 }))
    let reply = drive.docComments.reply(old, 'nová odpověď', LATER)
    drive.docComments.suggest(DOC, 'suggest.abc123')
    assert.deepEqual(await newsWith(drive.fetch), {
      itemIds: [...ids, reply],
      suggestionHashes: [hashSuggestionId('suggest.abc123')],
    })
  })

  it('says of a quiet Doc that nothing is new', async () => {
    assert.deepEqual(await newsWith(drive.fetch), { itemIds: [], suggestionHashes: [] })
  })

  it('never takes a refusal for nothing new', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    for (let step of ['comments', 'suggestions'] as const) {
      drive.failStep(step)
      assert.equal(await newsWith(drive.fetch), null, step)
      drive.heal()
    }
  })

  it('never takes a broken answer for nothing new, and logs none of its text', async (testContext) => {
    let logged = testContext.mock.method(console, 'error', () => {})
    drive.docComments.comment(DOC, 'tajná poznámka', LATER)
    let comments = '{"comments":[{"id":"a","content":"tajná poznámka"'
    let broken: [part: '/comments' | '/documents/', body: string][] = [
      ['/comments', comments],
      ['/comments', `${comments}}]}`],
      ['/comments', '[]'],
      ['/documents/', '{"tabs":[{"documentTab":{"body":{"content":[{"text":"tajná poznámka'],
      ['/documents/', '{}'],
    ]
    for (let [part, body] of broken) {
      let news = await newsWith(async (input, init) =>
        String(input).includes(part) ? new Response(body) : drive.fetch(input, init),
      )
      assert.equal(news, null, body)
    }
    assert.equal(logged.mock.calls.length, broken.length)
    assert.doesNotMatch(JSON.stringify(logged.mock.calls), /tajn/)
  })
})
