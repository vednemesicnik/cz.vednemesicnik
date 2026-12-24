import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import type { BatchRow } from '../data/artworks.server.ts'
import {
  approveBatch,
  printed,
  runHandoff,
  seedPrintIssue,
  tagged,
  withdrawBatch,
} from '../seed-print.server.ts'
import { createTestApp, seedArticle, seedBatch, type TestApp } from '../test-app.server.ts'

let app: TestApp
let issueId: string
let article: Awaited<ReturnType<typeof seedArticle>>
let batch: BatchRow

async function approvedBatch(count: number): Promise<BatchRow> {
  let added = await seedBatch(app, article, issueId, { count })
  await approveBatch(app, added.id)
  return added
}

function copies() {
  return printed(app, `article_${article.articleId}`)
}

function names(): string[] {
  return copies()
    .map((file) => file.name)
    .toSorted()
}

/** The Drive file each copy was made of, by the copy's name. */
function sources(): Record<string, string | null> {
  return Object.fromEntries(copies().map((file) => [file.name, file.copiedFrom]))
}

describe('the artworks with consent in the print folder', () => {
  beforeEach(async () => {
    app = await createTestApp()
    ;({ issueId } = await seedPrintIssue(app))
    article = await seedArticle(app, issueId)
    batch = await approvedBatch(2)
  })

  afterEach(async () => {
    await app.close()
  })

  it('are copied by Drive in their order, and none of their bytes is asked for', async () => {
    let asked: string[] = []
    let { error } = await runHandoff(app, {
      fetch(input, init) {
        asked.push(String(input))
        return app.drive.fetch(input, init)
      },
    })
    assert.equal(error, null)
    assert.deepEqual(sources(), {
      'obr-01.jpg': batch.artworks[0]?.driveFileId ?? '',
      'obr-02.jpg': batch.artworks[1]?.driveFileId ?? '',
    })
    assert.deepEqual(
      asked.filter((url) => /alt=media|\/export|\/upload\//.test(url)),
      [],
    )
  })

  it('stay as they are while nothing changed', async () => {
    await runHandoff(app)
    let before = copies().map((file) => file.id)
    assert.equal((await runHandoff(app)).error, null)
    assert.deepEqual(
      copies().map((file) => file.id),
      before,
    )
  })

  it('go to the bin with their consent, and no other picture takes their number', async () => {
    await runHandoff(app)
    await withdrawBatch(app, batch.id)
    await approvedBatch(1)
    assert.equal((await runHandoff(app)).error, null)
    assert.deepEqual(names(), ['obr-03.jpg'])
  })

  it('are not made again when somebody deleted one by hand', async () => {
    await runHandoff(app)
    app.drive.trash(copies()[0]?.id ?? '')
    assert.equal((await runHandoff(app)).error, null)
    assert.deepEqual(names(), ['obr-02.jpg'])
  })

  it('hold up no other when one is not copied', async () => {
    app.drive.failCopyOf(batch.artworks[0]?.driveFileId ?? '')
    let { error } = await runHandoff(app)
    assert.match(
      error ?? '',
      new RegExp(`^1 parts failed, the first: artwork ${batch.artworks[0]?.id}`),
    )
    assert.deepEqual(names(), ['obr-02.jpg'])

    app.drive.heal()
    assert.equal((await runHandoff(app)).error, null)
    assert.deepEqual(sources(), {
      'obr-02.jpg': batch.artworks[1]?.driveFileId ?? '',
      'obr-03.jpg': batch.artworks[0]?.driveFileId ?? '',
    })
  })

  it('are there once when the answer to a copy is lost', async () => {
    app.drive.loseReplyOnStep('copy')
    assert.notEqual((await runHandoff(app)).error, null)
    assert.equal((await runHandoff(app)).error, null)
    assert.deepEqual(names(), ['obr-01.jpg', 'obr-02.jpg'])
    for (let { id } of batch.artworks) assert.equal(tagged(app, `artwork_${id}`).length, 1)
  })

  it('go to the bin even when the run that copied them never wrote them down', async () => {
    app.drive.loseReplyOnStep('copy')
    await runHandoff(app)
    await withdrawBatch(app, batch.id)
    await approvedBatch(1)
    assert.equal((await runHandoff(app)).error, null)
    assert.deepEqual(names(), ['obr-03.jpg'])
  })

  for (let where of ['the same issue', 'another issue'] as const) {
    it(`stay where somebody moved one, in the folder of another article of ${where}`, async () => {
      let otherIssueId =
        where === 'the same issue' ? issueId : (await seedPrintIssue(app, 'VDM_2026_7')).issueId
      let other = await seedArticle(app, otherIssueId, 'Divadelní soubor')
      let added = await seedBatch(app, other, otherIssueId, { count: 1 })
      await approveBatch(app, added.id)
      await runHandoff(app)
      let moved = copies()[0]!
      let folder = tagged(app, `article_${other.articleId}`)[0]!
      app.drive.move(moved.id, folder.id)
      for (let turn = 0; turn < 2; turn++) {
        assert.equal((await runHandoff(app)).error, null)
        assert.equal(moved.isTrashed, false)
        assert.equal(moved.parentId, folder.id)
        assert.deepEqual(names(), ['obr-02.jpg'])
      }
    })
  }

  it('use up the number of a copy whose answer was lost, even once it is gone', async () => {
    await runHandoff(app)
    let [added] = (await approvedBatch(1)).artworks
    app.drive.loseReplyOnStep('copy')
    assert.notEqual((await runHandoff(app)).error, null)
    app.drive.remove(tagged(app, `artwork_${added?.id}`)[0]?.id ?? '')
    assert.equal((await runHandoff(app)).error, null)
    assert.deepEqual(names(), ['obr-01.jpg', 'obr-02.jpg', 'obr-04.jpg'])
  })
})
