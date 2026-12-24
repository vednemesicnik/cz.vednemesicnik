import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createFakeDrive } from './fake-drive.server.ts'
import { createPrintDrive } from './print-drive.server.ts'
import { createPrintFiles, MAX_TEXT_BYTES } from './print-files.server.ts'

const FILE = {
  createdTime: '2026-12-20T10:00:00.000Z',
  id: 'copy-1',
  modifiedTime: '2026-11-02T08:00:00.000Z',
  name: 'obr-01.jpg',
}
const TO = { name: 'obr-01.jpg', parentId: 'folder-1', tag: 'artwork_1' }

/** The calls against a Google that gives these answers one after another. */
function filesAnswering(...answers: (Response | Error)[]) {
  return createPrintFiles({
    accessToken: 'test-access-token',
    async fetch() {
      let next = answers.shift()
      if (next === undefined || next instanceof Error) throw next ?? new Error('no more answers')
      return next
    },
  })
}

function refusal(status: number, reason: string): Response {
  return Response.json({ error: { errors: [{ reason }], message: reason } }, { status })
}

describe('createPrintFiles', () => {
  it('reads a copy with the time it reached the folder, not the one of its original', async () => {
    let [file] = await filesAnswering(Response.json({ files: [FILE] })).childrenOf('folder-1')
    assert.deepEqual(file?.changedAt, Temporal.Instant.from('2026-12-20T10:00:00Z'))
    assert.equal(file?.tag, null)
  })

  it('reads every page of a folder, the oldest file first', async () => {
    let older = { ...FILE, createdTime: '2026-12-19T10:00:00.000Z', id: 'copy-0' }
    let files = await filesAnswering(
      Response.json({ files: [FILE], nextPageToken: 'more' }),
      Response.json({ files: [older] }),
    ).childrenOf('folder-1')
    assert.deepEqual(
      files.map((file) => file.id),
      ['copy-0', 'copy-1'],
    )
  })

  it('takes no list that may lack a file for the whole folder', async () => {
    for (let body of [
      {},
      { files: [FILE], incompleteSearch: true },
      { files: [{ ...FILE, createdTime: undefined }] },
    ]) {
      await assert.rejects(() => filesAnswering(Response.json(body)).childrenOf('folder-1'))
    }
  })

  it('tells a refused copy from one put off and from one that may have been made', async () => {
    let kinds: string[] = []
    for (let answer of [
      Response.json(FILE),
      refusal(403, 'cannotCopyFile'),
      refusal(404, 'notFound'),
      refusal(403, 'userRateLimitExceeded'),
      refusal(429, 'rateLimitExceeded'),
      refusal(503, 'backendError'),
      new Response('{"id":'),
      new Error('timeout'),
    ]) {
      kinds.push((await filesAnswering(answer).copy('file-1', TO)).kind)
    }
    assert.deepEqual(kinds, [
      'done',
      'refused',
      'refused',
      'busy',
      'busy',
      'unknown',
      'unknown',
      'unknown',
    ])
  })

  it('stops reading a text past the limit, and tells it from one that failed', async () => {
    let chunk = new Uint8Array(1024 * 1024)
    let sent = 0
    let body = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += chunk.byteLength
        controller.enqueue(chunk)
      },
    })
    assert.equal(await filesAnswering(new Response(body)).exportDocx('doc-1'), null)
    assert.ok(sent <= MAX_TEXT_BYTES + 3 * chunk.byteLength, 'the rest was not asked for')
    assert.equal(
      await filesAnswering(refusal(403, 'exportSizeLimitExceeded')).exportDocx('doc-1'),
      null,
    )
    await assert.rejects(() => filesAnswering(refusal(500, 'backendError')).exportDocx('doc-1'))
  })

  it('never takes a missing list of revisions for a Doc nobody edited', async () => {
    let since = Temporal.Instant.from('2026-12-20T10:00:00Z')
    let revision = (modifiedTime: string) => ({ modifiedTime })
    assert.equal(
      await filesAnswering(
        Response.json({
          nextPageToken: 'more',
          revisions: [revision('2026-12-19T10:00:00Z')],
        }),
        Response.json({ revisions: [revision('2026-12-21T10:00:00Z')] }),
      ).isRevisedSince('doc-1', since),
      true,
    )
    await assert.rejects(() => filesAnswering(Response.json({})).isRevisedSince('doc-1', since))
  })

  it('counts a file already gone as binned and as no file', async () => {
    await filesAnswering(refusal(404, 'notFound')).bin('copy-1')
    assert.equal(await filesAnswering(refusal(404, 'notFound')).fileOf('copy-1'), null)
  })
})

describe('createPrintDrive', () => {
  it('ends every call once the run’s signal aborts', async () => {
    let drive = createFakeDrive()
    let run = new AbortController()
    let { files } = createPrintDrive({
      accessToken: 'test-access-token',
      async fetch(input, init) {
        init?.signal?.throwIfAborted()
        return drive.fetch(input, init)
      },
      signal: run.signal,
    })
    assert.deepEqual(await files.childrenOf('folder-1'), [])
    run.abort()
    await assert.rejects(() => files.childrenOf('folder-1'))
  })
})
