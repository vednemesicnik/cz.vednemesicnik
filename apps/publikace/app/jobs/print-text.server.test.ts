import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { articles, printArticles } from '../data/schema.generated.ts'
import { TEXT_CHANGED_KEPT_NOTE, TEXT_CHANGED_NOTE } from '../domain/print-sheet.ts'
import {
  MARKED_AT,
  printed,
  replaceVersion,
  runHandoff,
  seedPrintIssue,
  seedVersion,
  sheetRows,
  tagged,
} from '../seed-print.server.ts'
import { createTestApp, seedArticle, type TestApp } from '../test-app.server.ts'

const NAME = 'Kavárna v knihovně'
/* When the text was typed, in the first final version. */
const WRITTEN_AT = MARKED_AT.subtract({ hours: 1 })
const REWRITTEN_AT = MARKED_AT.add({ hours: 20 })
const REMARKED_AT = MARKED_AT.add({ hours: 24 })

let app: TestApp
let issueId: string
let articleId: string
let docId: string
let folderTag: string
let versionId: string

/** The texts in the article's folder: each one's ID, content and tag. */
function texts() {
  return printed(app, folderTag).map((file) => ({
    content: file.content,
    id: file.id,
    tag: Object.values(file.appProperties)[0],
  }))
}

/** The only text the designer has. */
function text() {
  let all = texts()
  assert.equal(all.length, 1, 'exactly one text is in the folder')
  return all[0]!
}

/** The authors rewrote the text and agreed to it again. */
async function newVersion(): Promise<string> {
  app.drive.writeDoc(docId, 'druhé znění', REWRITTEN_AT)
  return replaceVersion(app, articleId, { markedAt: REMARKED_AT, versionId })
}

describe('the approved text in the print folder', () => {
  beforeEach(async () => {
    app = await createTestApp()
    ;({ issueId } = await seedPrintIssue(app))
    ;({ articleId, docId } = await seedArticle(app, issueId, NAME))
    folderTag = `article_${articleId}`
    app.drive.writeDoc(docId, 'první znění', WRITTEN_AT)
    versionId = await seedVersion(app, articleId, { isApproved: true })
  })

  afterEach(async () => {
    await app.close()
  })

  it('is copied by Drive alone, without the comments and suggestions of the Doc', async () => {
    let { calls, error } = await runHandoff(app)
    assert.equal(error, null)
    assert.equal(text().content, 'první znění')
    assert.equal(text().tag, `text_${articleId}_${versionId}`)
    assert.equal(app.drive.files().find((file) => file.id === text().id)?.hasCopiedComments, false)
    assert.deepEqual(
      calls.filter((call) => call.includes('/export') || call.includes('/upload')),
      [],
    )
  })

  it('stays as it is while nothing changed', async () => {
    await runHandoff(app)
    let before = app.drive.files().length
    assert.equal((await runHandoff(app)).error, null)
    assert.equal(app.drive.files().length, before)
  })

  it('gives way to a new version in the same Doc, so the designer’s link stays', async () => {
    await runHandoff(app)
    let { id } = text()
    let newer = await newVersion()
    assert.equal((await runHandoff(app)).error, null)
    assert.deepEqual(text(), {
      content: 'druhé znění',
      id,
      tag: `text_${articleId}_${newer}`,
    })
  })

  it('exports a new version from a copy without comments, never from the authors’ Doc', async () => {
    await runHandoff(app)
    await newVersion()
    let { calls } = await runHandoff(app)
    let exported = calls.filter((call) => call.endsWith('/export'))
    assert.equal(exported.length, 1)
    assert.ok(!exported[0]?.includes(docId))
    let source = app.drive.files().find((file) => exported[0]?.includes(`/${file.id}/`))
    assert.equal(source?.hasCopiedComments, false)
    assert.equal(source?.isTrashed, true, 'the copy went to the bin again')
  })

  it('waits for a new approval once the Doc changed, and keeps the last approved text', async () => {
    app.drive.writeDoc(docId, 'neschválené', REWRITTEN_AT)
    assert.equal((await runHandoff(app)).error, null)
    assert.deepEqual(texts(), [])
    assert.equal(sheetRows(app, issueId)[0]?.[5], TEXT_CHANGED_NOTE)
  })

  it('says in the sheet that the text in the folder is the last approved one', async () => {
    await runHandoff(app)
    app.drive.writeDoc(docId, 'neschválené', REWRITTEN_AT)
    assert.equal((await runHandoff(app)).error, null)
    assert.equal(text().content, 'první znění')
    assert.equal(sheetRows(app, issueId)[0]?.[5], TEXT_CHANGED_KEPT_NOTE)
  })

  it('is not taken from a Doc that changes while it is being copied', async () => {
    let isEdited = false
    app.drive.onCall((call) => {
      if (isEdited || !call.endsWith(`/${docId}/copy`)) return
      isEdited = true
      app.drive.writeDoc(docId, 'neschválené', REWRITTEN_AT)
    })
    assert.equal((await runHandoff(app)).error, null)
    assert.equal(isEdited, true)
    assert.deepEqual(texts(), [], 'the copy is in the bin')
  })

  it('does not carry the article’s name before it is seen to be the approved one', async () => {
    app.drive.onCall((call) => {
      if (call.endsWith(`/${docId}/copy`)) app.drive.writeDoc(docId, 'neschválené', REWRITTEN_AT)
    })
    app.drive.failStep('trash')
    assert.notEqual((await runHandoff(app)).error, null)
    assert.deepEqual(
      printed(app, folderTag).map((file) => file.name),
      [`draft_${articleId}`],
    )
    app.drive.heal()
    assert.equal((await runHandoff(app)).error, null)
    assert.deepEqual(texts(), [])
  })

  it('takes the place of the older one even when the Doc changed after a swap cut short', async () => {
    await runHandoff(app)
    let { id } = text()
    let newer = await newVersion()
    app.drive.refuseStep('replaceDoc')
    app.drive.failTrashOf(id)
    assert.notEqual((await runHandoff(app)).error, null)
    assert.equal(texts().length, 2)
    app.drive.heal()
    app.drive.writeDoc(docId, 'neschválené', REMARKED_AT.add({ hours: 1 }))
    assert.equal((await runHandoff(app)).error, null)
    assert.equal(text().content, 'druhé znění')
    assert.equal(text().tag, `text_${articleId}_${newer}`)
    assert.equal(sheetRows(app, issueId)[0]?.[5], TEXT_CHANGED_KEPT_NOTE)
  })

  it('is recorded after a swap cut short even when the Doc is not read any more', async () => {
    await runHandoff(app)
    let newer = await newVersion()
    app.drive.refuseStep('replaceDoc')
    app.drive.failTrashOf(text().id)
    await runHandoff(app)
    app.drive.heal()
    app.drive.remove(docId)
    assert.match((await runHandoff(app)).error ?? '', /the Doc is gone/)
    assert.equal(text().tag, `text_${articleId}_${newer}`)
    let row = await app.database.find(printArticles, { article_id: articleId })
    assert.equal(row?.text_file_id, text().id)
    assert.equal(row?.text_final_version_id, newer)
  })

  for (let [step, reason] of [
    ['replaceDoc', 'Drive refuses to replace it'],
    ['export', 'it is too large to export'],
  ] as const) {
    it(`gets a new link when ${reason}`, async () => {
      await runHandoff(app)
      let { id } = text()
      let newer = await newVersion()
      app.drive.refuseStep(step)
      assert.equal((await runHandoff(app)).error, null)
      assert.notEqual(text().id, id)
      assert.equal(text().content, 'druhé znění')
      assert.equal(text().tag, `text_${articleId}_${newer}`)
      let row = await app.database.find(printArticles, { article_id: articleId })
      assert.equal(row?.text_file_id, text().id)
    })
  }

  for (let step of ['copy', 'export', 'replaceDoc'] as const) {
    it(`keeps the text and its link alone in the folder while „${step}“ does not answer`, async () => {
      await runHandoff(app)
      let before = text()
      await newVersion()
      app.drive.failStep(step)
      assert.match((await runHandoff(app)).error ?? '', /^1 parts failed, the first: text of/)
      assert.deepEqual(text(), before)
    })
  }

  it('is copied again after somebody deleted it', async () => {
    await runHandoff(app)
    app.drive.trash(text().id)
    assert.equal((await runHandoff(app)).error, null)
    assert.equal(text().content, 'první znění')
  })

  it('is renamed with the article', async () => {
    await runHandoff(app)
    await app.database.update(articles, articleId, { name: 'Kavárna v podkroví' })
    assert.equal((await runHandoff(app)).error, null)
    assert.deepEqual(
      [...tagged(app, folderTag), ...tagged(app, text().tag ?? '')].map((file) => file.name),
      ['Kavárna v podkroví', 'Kavárna v podkroví'],
    )
  })

  for (let step of ['copy', 'tag', 'export', 'replaceDoc', 'trash'] as const) {
    it(`leaves one text and the same link when the answer to „${step}“ is lost`, async () => {
      await runHandoff(app)
      let { id } = text()
      let newer = await newVersion()
      app.drive.loseReplyOnStep(step)
      await runHandoff(app)
      app.drive.heal()
      assert.equal((await runHandoff(app)).error, null)
      assert.deepEqual(text(), {
        content: 'druhé znění',
        id,
        tag: `text_${articleId}_${newer}`,
      })
    })
  }

  for (let step of ['copy', 'tag'] as const) {
    it(`leaves one first text when the answer to „${step}“ is lost`, async () => {
      app.drive.loseReplyOnStep(step)
      assert.notEqual((await runHandoff(app)).error, null)
      app.drive.heal()
      assert.equal((await runHandoff(app)).error, null)
      assert.equal(text().content, 'první znění')
      assert.equal(tagged(app, `draft_${articleId}`).length, 0)
    })
  }
})
