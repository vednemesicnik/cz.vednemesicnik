import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { createPrintHandoffStore } from '../data/print-handoff.server.ts'
import { printArticles, printArtworks, printHandoffs } from '../data/schema.generated.ts'
import { stamp } from '../domain/time.ts'
import {
  approveBatch,
  printed,
  replaceVersion,
  runHandoff,
  seedPrintIssue,
  seedVersion,
  tagged,
} from '../seed-print.server.ts'
import { createTestApp, seedArticle, seedBatch, type TestApp } from '../test-app.server.ts'

const AT = Temporal.Instant.from('2026-12-23T09:30:00Z')

let app: TestApp

async function fullIssue(name: string) {
  let { issueId, printFolderId } = await seedPrintIssue(app, name)
  let article = await seedArticle(app, issueId, `Článek ${name}`)
  let versionId = await seedVersion(app, article.articleId, { isApproved: true })
  let batch = await seedBatch(app, article, issueId, { count: 2 })
  await approveBatch(app, batch.id)
  return { ...article, artworks: batch.artworks, issueId, printFolderId, versionId }
}

function summaryOf(issueId: string) {
  return createPrintHandoffStore(app.database).summaryOf(issueId)
}

describe('a run of the print handoff', () => {
  beforeEach(async () => {
    app = await createTestApp()
  })

  afterEach(async () => {
    await app.close()
  })

  it('writes down what each open issue holds', async () => {
    let first = await fullIssue('VDM_2026_6')
    let second = await fullIssue('VDM_2026_7')
    assert.equal((await runHandoff(app, { at: AT })).error, null)
    for (let { issueId } of [first, second]) {
      assert.deepEqual(await summaryOf(issueId), { artworks: 2, filledAt: AT, texts: 1 })
    }
  })

  it('goes on past an issue that fails, and does not count it as gone through', async () => {
    let bad = await fullIssue('VDM_2026_6')
    let good = await fullIssue('VDM_2026_7')
    app.drive.trash(bad.printFolderId)
    assert.match((await runHandoff(app, { at: AT })).error ?? '', new RegExp(bad.issueId))
    assert.equal(await summaryOf(bad.issueId), null)
    assert.equal((await summaryOf(good.issueId))?.texts, 1)
  })

  it('starts nothing more once its time is up, which is no failure, and ends in the next run', async () => {
    let first = await fullIssue('VDM_2026_6')
    let second = await fullIssue('VDM_2026_7')
    let clock = AT
    app.drive.onCall((call) => {
      if (call.endsWith(`/${first.docId}/copy`)) clock = clock.add({ minutes: 5 })
    })
    let { error } = await runHandoff(app, { at: AT, now: () => clock })
    assert.equal(error, null)
    assert.equal(await summaryOf(first.issueId), null)
    assert.equal(printed(app, `article_${first.articleId}`).length, 1, 'the text, no artwork')
    assert.equal(tagged(app, `sheet_${first.issueId}`).length, 1, 'the sheet is written still')
    assert.equal(tagged(app, `sheet_${second.issueId}`).length, 0)

    let later = AT.add({ hours: 1 })
    assert.equal((await runHandoff(app, { at: later })).error, null)
    for (let { issueId } of [first, second]) {
      assert.deepEqual(await summaryOf(issueId), { artworks: 2, filledAt: later, texts: 1 })
    }
  })

  it('takes everything a run left on Drive before it could write it down', async () => {
    let { articleId, issueId } = await fullIssue('VDM_2026_6')
    await runHandoff(app, { at: AT })
    let before = app.drive.files().map((file) => file.id)
    /* As the process died just before the database. */
    await app.database.deleteMany(printArtworks, { where: { article_id: articleId } })
    await app.database.delete(printArticles, { article_id: articleId })
    await app.database.delete(printHandoffs, { issue_id: issueId })

    assert.equal((await runHandoff(app, { at: AT })).error, null)
    assert.deepEqual(
      app.drive.files().map((file) => file.id),
      before,
    )
    assert.deepEqual(await summaryOf(issueId), { artworks: 2, filledAt: AT, texts: 1 })
  })

  it('keeps what the script made and reported, though Drive hides its tags from the app', async () => {
    let { docId, articleId, issueId, versionId } = await fullIssue('VDM_2026_6')
    await runHandoff(app, { at: AT })
    for (let file of app.drive.files()) file.appProperties = {}
    let before = app.drive.files().map((file) => file.id)
    assert.equal((await runHandoff(app, { at: AT })).error, null)
    assert.deepEqual(
      app.drive.files().map((file) => file.id),
      before,
    )

    app.drive.writeDoc(docId, 'druhé znění', AT.subtract({ hours: 2 }))
    let markedAt = AT.subtract({ hours: 1 })
    let newer = await replaceVersion(app, articleId, { markedAt, versionId })
    assert.equal((await runHandoff(app, { at: AT })).error, null)
    let [text, ...others] = tagged(app, `text_${articleId}_${newer}`)
    assert.equal(others.length, 0)
    assert.ok(before.includes(text?.id ?? ''), 'the designer’s link stays')
    assert.equal(text?.content, 'druhé znění')
    assert.deepEqual(await summaryOf(issueId), { artworks: 2, filledAt: AT, texts: 1 })
  })

  it('leaves an issue a run of the script holds', async () => {
    let { issueId } = await fullIssue('VDM_2026_6')
    await app.database.create(printHandoffs, {
      claim_key: 'run-of-the-script',
      claimed_at: stamp(AT.subtract({ minutes: 3 })),
      issue_id: issueId,
    })
    assert.deepEqual(await runHandoff(app, { at: AT }), { calls: [], error: null })
  })

  it('names what failed by its ID, never by a name', async (testContext) => {
    let lines: string[] = []
    testContext.mock.method(console, 'error', (line: unknown) => void lines.push(String(line)))
    let { articleId } = await fullIssue('VDM_2026_6')
    app.drive.failStep('copy')
    app.drive.failStep('sheets')
    let { error } = await runHandoff(app, { at: AT })
    assert.match(error ?? '', /^4 parts failed/)
    assert.equal(lines.length, 4)
    assert.ok(lines[0]?.includes(articleId))
    for (let line of [...lines, error ?? '']) assert.ok(!/Článek|VDM_/.test(line), line)
  })
})
