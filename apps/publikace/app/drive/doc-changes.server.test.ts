import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { beforeEach, describe, it } from 'remix/test'

import { createDocChanges, type DocChange } from './doc-changes.server.ts'
import { createFakeDrive, type FakeDrive } from './fake-drive.server.ts'

const DOC = 'fake-article-doc'
const MARKED = Temporal.Instant.from('2026-12-14T08:00:00Z')
const LATER = MARKED.add({ hours: 1 })
const LATEST = MARKED.add({ hours: 2 })

let drive: FakeDrive
let contentHash: string | null

function changesWith(fetch: typeof globalThis.fetch) {
  return createDocChanges({ accessToken: 'test-access-token', fetch })
}

function changeSince(hash = contentHash, fetch = drive.fetch): Promise<DocChange> {
  return changesWith(fetch).changeSince({ baseline: MARKED, contentHash: hash, docId: DOC })
}

describe('createDocChanges', () => {
  beforeEach(async () => {
    drive = createFakeDrive()
    drive.seedDoc(DOC, 'Noční autobusy', 'fake-folder')
    drive.writeDoc(DOC, 'První znění', MARKED)
    let content = await changesWith(drive.fetch).contentOf(DOC)
    contentHash = content.kind === 'read' ? content.hash : null
    assert.match(contentHash ?? '', /^[0-9a-f]{64}$/)
  })

  it('asks for no revisions while the text is as it was', async () => {
    drive.calls.length = 0
    assert.deepEqual(await changeSince(), { kind: 'same', revisionId: 'revision-1' })
    assert.equal(drive.calls.filter((call) => call.includes('/revisions')).length, 0)
    assert.deepEqual(await changeSince(null), { kind: 'same', revisionId: null })
  })

  it('tells an edit Drive does not list yet from an unchanged Doc', async (testContext) => {
    let logged = testContext.mock.method(console, 'error', () => {})
    drive.typeInDoc(DOC, 'Druhé znění')
    assert.deepEqual(await changeSince(), { kind: 'undated' })
    assert.equal(logged.mock.calls.length, 1)
    drive.writeDoc(DOC, 'Druhé znění', LATER)
    assert.deepEqual(await changeSince(), { at: LATER, kind: 'changed' })
  })

  it('finds the text as it was under an open suggestion and once it is rejected', async () => {
    drive.suggestInDoc(DOC, 'suggest.1', LATER)
    assert.deepEqual(await changeSince(), { kind: 'same', revisionId: 'revision-2' })
    drive.rejectSuggestions(DOC, LATEST)
    assert.deepEqual(await changeSince(), { kind: 'same', revisionId: 'revision-3' })
  })

  it('finds an accepted suggestion and an edit, and when the Doc was last revised', async () => {
    drive.suggestInDoc(DOC, 'suggest.1', LATER)
    drive.acceptSuggestions(DOC, LATEST)
    assert.deepEqual(await changeSince(), { at: LATEST, kind: 'changed' })
    drive.writeDoc(DOC, 'Druhé znění', LATER)
    assert.deepEqual(await changeSince(), { at: LATEST, kind: 'changed' })
  })

  it('counts every revision when there is nothing to compare with', async () => {
    drive.suggestInDoc(DOC, 'suggest.1', LATER)
    assert.deepEqual(await changeSince(null), { at: LATER, kind: 'changed' })
  })

  it('counts a revision of a Doc that cannot be compared any more', async () => {
    drive.writeDoc(DOC, 'První znění\uE907', LATER)
    assert.deepEqual(await changeSince(), { at: LATER, kind: 'changed' })
  })

  it('reads every page of the revisions', async () => {
    let pages = [
      { nextPageToken: 'more', revisions: [{ modifiedTime: LATER.toString() }] },
      { revisions: [{ modifiedTime: LATEST.toString() }] },
    ]
    let change = await changeSince(null, async () => Response.json(pages.shift()))
    assert.deepEqual(change, { at: LATEST, kind: 'changed' })
  })

  it('never takes a refusal or a broken answer for an unchanged Doc, and logs none of its text', async (testContext) => {
    let logged = testContext.mock.method(console, 'error', () => {})
    drive.writeDoc(DOC, 'Druhé znění', LATER)
    for (let step of ['revisions', 'content'] as const) {
      drive.failStep(step)
      assert.deepEqual(await changeSince(), { kind: 'unavailable' }, step)
      drive.heal()
    }
    let broken: [part: '/revisions' | '/documents/', body: string][] = [
      ['/revisions', '{}'],
      ['/revisions', '{"revisions":[{}]}'],
      ['/documents/', '{}'],
      ['/documents/', '{"tabs":[{"documentTab":{"body":{"content":[]}}}]}'],
      ['/documents/', '{"tabs":[{"documentTab":{"body":{"content":[{"text":"tajná poznámka'],
    ]
    for (let [part, body] of broken) {
      let change = await changeSince(contentHash, async (input, init) =>
        String(input).includes(part) ? new Response(body) : drive.fetch(input, init),
      )
      assert.deepEqual(change, { kind: 'unavailable' }, body)
    }
    assert.equal(logged.mock.calls.length, 2 + broken.length)
    assert.doesNotMatch(JSON.stringify(logged.mock.calls), /tajn/)
  })
})
