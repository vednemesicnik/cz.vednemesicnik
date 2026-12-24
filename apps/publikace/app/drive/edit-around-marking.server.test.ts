import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { createArticleStore } from '../data/articles.server.ts'
import { finalVersions } from '../data/schema.generated.ts'
import { TEXT_CHANGED_NOTE } from '../domain/print-sheet.ts'
import { stamp } from '../domain/time.ts'
import { approveClauses } from '../seed-approval.server.ts'
import { printed, runHandoff, seedPrintIssue, sheetRows } from '../seed-print.server.ts'
import { createTestApp, seedArticle, type TestApp } from '../test-app.server.ts'
import { createArtworkFiles } from './artwork-files.server.ts'
import { createDocChanges } from './doc-changes.server.ts'
import { createDocComments } from './doc-comments.server.ts'
import { checkAllDocRevisions } from './doc-revisions.server.ts'
import { type FinalVersionSetup, markFinalVersion } from './final-version.server.ts'

const PROOFREADER = { email: 'lenka.svobodova@vednemesicnik.test', name: 'Lenka Svobodová' }
/** What Drive gives as the Doc's `modifiedTime` at the marking. */
const LISTED_AT = Temporal.Instant.from('2026-11-20T08:30:00Z')
/** When the Doc is read for the marking, by Google's clock. */
const READ_AT = Temporal.Instant.from('2026-11-20T09:00:00Z')
const BEFORE = READ_AT.subtract({ seconds: 10 })
const DURING = READ_AT.add({ seconds: 2 })
/* What the Docs API writes for a picture, so the Doc cannot be compared. */
const PICTURE = '\uE907'
const FINAL = `konečné znění${PICTURE}`
const EDITED = `pozměněné znění${PICTURE}`

let app: TestApp
let articleId: string
let docId: string
let issueId: string
let setup: FinalVersionSetup

async function mark(): Promise<void> {
  let takenAt = READ_AT.subtract({ hours: 1 })
  await setup.articles.takeProofreading(articleId, PROOFREADER, takenAt, 'writing')
  let outcome = await markFinalVersion(setup, { by: PROOFREADER, id: articleId, takenAt })
  assert.equal(outcome.kind, 'done')
  await approveClauses(app, articleId, READ_AT.add({ hours: 1 }))
}

async function baseline(): Promise<string | null | undefined> {
  let version = await app.database.findOne(finalVersions, { where: { article_id: articleId } })
  return version?.doc_modified_at
}

/** Whether the issue's page finds the article edited after its approval. */
async function isRevisedOnPage(): Promise<boolean> {
  let deps = {
    articles: setup.articles,
    docChanges: setup.docChanges('test-access-token'),
    files: setup.files('test-access-token'),
  }
  let targets = await setup.articles.listDocCheckTargets(issueId)
  assert.equal(targets.length, 1)
  return (await checkAllDocRevisions(deps, targets)).revised.length > 0
}

/** The text two runs an hour apart give out, as a Doc that cannot be compared needs, and the note. */
async function printedText(): Promise<{ note: unknown; text: string | null }> {
  for (let minutes of [0, 60]) {
    let { error } = await runHandoff(app, { at: Temporal.Now.instant().add({ minutes }) })
    assert.equal(error, null)
  }
  return {
    note: sheetRows(app, issueId)[0]?.[5],
    text: printed(app, `article_${articleId}`)[0]?.content ?? null,
  }
}

describe('an edit around the marking of a Doc that cannot be compared', () => {
  beforeEach(async () => {
    app = await createTestApp()
    ;({ issueId } = await seedPrintIssue(app))
    ;({ articleId, docId } = await seedArticle(app, issueId, 'Kavárna v knihovně'))
    let { fetch } = app.drive
    setup = {
      articles: createArticleStore(app.database),
      docChanges: (accessToken) => createDocChanges({ accessToken, fetch }),
      docComments: (accessToken) => createDocComments({ accessToken, fetch }),
      files: (accessToken) => createArtworkFiles({ accessToken, fetch }),
      now: () => READ_AT.add({ seconds: 5 }),
      token: async () => ({
        accessToken: 'test-access-token',
        expiresAt: READ_AT.add({ hours: 1 }),
        ok: true,
      }),
    }
    app.drive.writeDoc(docId, `první znění${PICTURE}`, LISTED_AT)
    app.drive.answerAt(READ_AT)
  })

  afterEach(async () => {
    await app.close()
  })

  it('made before it holds nothing back, though Drive lists the edit only after it', async () => {
    app.drive.typeInDoc(docId, FINAL)
    await mark()
    app.drive.writeDoc(docId, FINAL, BEFORE)
    assert.equal(await isRevisedOnPage(), false)
    assert.deepEqual(await printedText(), { note: '', text: FINAL })
  })

  for (let isPageFirst of [true, false]) {
    it(`made while Google makes the PDF is a change, met by ${isPageFirst ? 'the page' : 'the print run'} first`, async () => {
      app.drive.onCall((call) => {
        if (call.endsWith('/export')) app.drive.writeDoc(docId, EDITED, DURING)
      })
      await mark()
      if (isPageFirst) assert.equal(await isRevisedOnPage(), true)
      assert.deepEqual(await printedText(), { note: TEXT_CHANGED_NOTE, text: null })
    })
  }

  it('made during it is a change even when the Docs API does not show it at once', async () => {
    await mark()
    app.drive.writeDoc(docId, EDITED, DURING)
    assert.equal(await isRevisedOnPage(), true)
  })

  it('made right after it is a change, however fast the app’s own clock runs', async () => {
    setup.now = () => READ_AT.add({ minutes: 10 })
    await mark()
    app.drive.writeDoc(docId, EDITED, READ_AT.add({ minutes: 1 }))
    assert.equal(await isRevisedOnPage(), true)
  })

  it('counts from the Doc’s modifiedTime when that is later', async () => {
    let later = READ_AT.add({ seconds: 1 })
    app.drive.touch(docId, later)
    await mark()
    assert.equal(await baseline(), stamp(later))
  })

  it('counts from the Doc’s modifiedTime when Google’s answer has no time', async () => {
    app.drive.answerAt(null)
    await mark()
    assert.equal(await baseline(), stamp(LISTED_AT))
  })

  it('counts from the Doc’s modifiedTime when the content can be compared', async () => {
    app.drive.writeDoc(docId, 'bez obrázku', LISTED_AT)
    await mark()
    assert.equal(await baseline(), stamp(LISTED_AT))
  })
})
