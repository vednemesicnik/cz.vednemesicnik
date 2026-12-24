import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { printArticles } from '../data/schema.generated.ts'
import {
  approveBatch,
  printed,
  runHandoff,
  seedGroup,
  seedPrintIssue,
  seedVersion,
  sheetRows,
  tagged,
  withdrawBatch,
} from '../seed-print.server.ts'
import { createTestApp, seedArticle, seedBatch, type TestApp } from '../test-app.server.ts'

const NOTE = '=HYPERLINK("https://external.test")'

let app: TestApp
let issueId: string
let printFolderId: string

/** An article with an approved text and one artwork with consent. */
async function fullArticle(name: string) {
  let article = await seedArticle(app, issueId, name)
  await seedVersion(app, article.articleId, { isApproved: true })
  let batch = await seedBatch(app, article, issueId, { count: 1, signatures: ['+420 Klára'] })
  await approveBatch(app, batch.id)
  return { ...article, batchId: batch.id }
}

function standing(tag: string): boolean {
  return tagged(app, tag).length === 1
}

describe('one issue’s print folder', () => {
  beforeEach(async () => {
    app = await createTestApp()
    ;({ issueId, printFolderId } = await seedPrintIssue(app))
  })

  afterEach(async () => {
    await app.close()
  })

  it('gets a folder for each article and group that has something, and one sheet', async () => {
    let { articleId } = await fullArticle('Kavárna v knihovně')
    let waiting = await seedArticle(app, issueId, 'Rozhovor s ředitelkou')
    let group = await seedGroup(app, issueId, { name: 'Zadní strana', note: NOTE })
    await approveBatch(app, (await seedBatch(app, group, issueId, { count: 1 })).id)
    let empty = await seedGroup(app, issueId, { name: 'Obálka', note: '' })

    assert.equal((await runHandoff(app)).error, null)
    let [folder] = tagged(app, `article_${articleId}`)
    assert.equal(folder?.name, 'Kavárna v knihovně')
    assert.equal(folder?.parentId, printFolderId)
    assert.equal(standing(`article_${waiting.articleId}`), false)
    assert.equal(standing(`group_${group.groupId}`), true)
    assert.equal(standing(`group_${empty.groupId}`), false)
    assert.deepEqual(
      sheetRows(app, issueId).map((row) => row.slice(0, 6)),
      [
        ['Kavárna v knihovně', 'Kavárna v knihovně', 'obr-01.jpg', '+420 Klára', '', ''],
        ['Zadní strana', '', 'obr-01.jpg', '', '', NOTE],
      ],
    )
  })

  it('is never made again once it is gone', async () => {
    await fullArticle('Kavárna v knihovně')
    app.drive.trash(printFolderId)
    let before = app.drive.files().length
    let { error } = await runHandoff(app)
    assert.match(error ?? '', /the print folder is missing/)
    assert.equal(app.drive.files().length, before)
  })

  it('loses the folder of an article that holds nothing any more', async () => {
    let article = await seedArticle(app, issueId)
    let batch = await seedBatch(app, article, issueId, { count: 1 })
    await approveBatch(app, batch.id)
    await runHandoff(app)
    assert.equal(standing(`article_${article.articleId}`), true)
    await withdrawBatch(app, batch.id)
    assert.equal((await runHandoff(app)).error, null)
    assert.equal(standing(`article_${article.articleId}`), false)
    assert.deepEqual(sheetRows(app, issueId), [])
  })

  it('goes on past an article whose folder is not made', async () => {
    let bad = await fullArticle('Kavárna v knihovně')
    let good = await fullArticle('Proč nechodíme volit')
    app.drive.failCreate('Kavárna v knihovně')
    let { error } = await runHandoff(app)
    assert.match(error ?? '', new RegExp(`^1 parts failed, the first: article ${bad.articleId}`))
    assert.equal(printed(app, `article_${good.articleId}`).length, 2)
    assert.deepEqual(
      sheetRows(app, issueId).map((row) => row[0]),
      ['Proč nechodíme volit'],
    )
  })

  it('copies the artworks of an article whose text fails', async () => {
    let { articleId, docId } = await fullArticle('Kavárna v knihovně')
    app.drive.failCopyOf(docId)
    assert.match((await runHandoff(app)).error ?? '', /^1 parts failed, the first: text of/)
    assert.deepEqual(
      printed(app, `article_${articleId}`).map((file) => file.name),
      ['obr-01.jpg'],
    )
  })

  it('has one folder and one sheet when the answers that made them are lost', async () => {
    let { articleId } = await fullArticle('Kavárna v knihovně')
    app.drive.loseReplyOnCreate('Kavárna v knihovně')
    app.drive.loseReplyOnCreate('Podklady')
    assert.notEqual((await runHandoff(app)).error, null)
    app.drive.heal()
    assert.equal((await runHandoff(app)).error, null)
    assert.equal(standing(`article_${articleId}`), true)
    assert.equal(standing(`sheet_${issueId}`), true)
  })

  it('gets a new sheet after somebody deleted it', async () => {
    await fullArticle('Kavárna v knihovně')
    await runHandoff(app)
    let [old] = tagged(app, `sheet_${issueId}`)
    app.drive.trash(old?.id ?? '')
    assert.equal((await runHandoff(app)).error, null)
    assert.notEqual(tagged(app, `sheet_${issueId}`)[0]?.id, old?.id)
    assert.equal(sheetRows(app, issueId).length, 1)
  })

  it('copies anew into a new folder when the article’s was deleted', async () => {
    let { articleId } = await fullArticle('Kavárna v knihovně')
    await runHandoff(app)
    let [old] = tagged(app, `article_${articleId}`)
    app.drive.trash(old?.id ?? '')
    assert.equal((await runHandoff(app)).error, null)
    assert.deepEqual(
      printed(app, `article_${articleId}`)
        .map((file) => file.name)
        .toSorted(),
      ['Kavárna v knihovně', 'obr-02.jpg'],
    )
  })

  it('makes no second copy of what somebody moved out of a folder before deleting it', async () => {
    let bad = await fullArticle('Kavárna v knihovně')
    let other = await fullArticle('Proč nechodíme volit')
    await runHandoff(app)
    let moved = printed(app, `article_${bad.articleId}`).map((file) => file.id)
    let otherFolder = tagged(app, `article_${other.articleId}`)[0]?.id ?? ''
    for (let id of moved) app.drive.move(id, otherFolder)
    app.drive.trash(tagged(app, `article_${bad.articleId}`)[0]?.id ?? '')
    let rows = sheetRows(app, issueId)

    app.drive.failCopyOf(bad.docId)
    for (let turn = 0; turn < 2; turn++) {
      assert.equal((await runHandoff(app)).error, null)
      assert.deepEqual(printed(app, `article_${bad.articleId}`), [])
      assert.equal(printed(app, `article_${other.articleId}`).length, 4)
      assert.deepEqual(sheetRows(app, issueId), rows)
    }
  })

  it('keeps a moved text recorded when its folder is deleted and the Doc is not read', async () => {
    let { articleId, docId } = await fullArticle('Kavárna v knihovně')
    await runHandoff(app)
    let text = printed(app, `article_${articleId}`).find((file) => file.name !== 'obr-01.jpg')!
    app.drive.move(text.id, printFolderId)
    app.drive.trash(tagged(app, `article_${articleId}`)[0]?.id ?? '')
    app.drive.remove(docId)
    assert.match((await runHandoff(app)).error ?? '', /the Doc is gone/)
    let row = await app.database.find(printArticles, { article_id: articleId })
    assert.equal(row?.text_file_id, text.id)
  })

  it('loses a moved picture too when its article holds nothing any more', async () => {
    let article = await seedArticle(app, issueId)
    let batch = await seedBatch(app, article, issueId, { count: 1 })
    await approveBatch(app, batch.id)
    let other = await fullArticle('Proč nechodíme volit')
    await runHandoff(app)
    let moved = printed(app, `article_${article.articleId}`)[0]!
    app.drive.move(moved.id, tagged(app, `article_${other.articleId}`)[0]?.id ?? '')
    await withdrawBatch(app, batch.id)
    assert.equal((await runHandoff(app)).error, null)
    assert.equal(moved.isTrashed, true)
    assert.equal(printed(app, `article_${other.articleId}`).length, 2)
  })
})
