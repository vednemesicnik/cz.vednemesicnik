import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { finalVersions } from '../../data/schema.generated.ts'
import { TEXT_CHANGED_NOTE } from '../../domain/print-sheet.ts'
import { textOf } from '../../plain-text.ts'
import { keepDocContent, seedApproval } from '../../seed-approval.server.ts'
import { printed, runHandoff, seedPrintIssue, sheetRows } from '../../seed-print.server.ts'
import {
  connectDriveAccount,
  createTestApp,
  seedAdmin,
  seedArticle,
  type TestApp,
  type TestBrowser,
} from '../../test-app.server.ts'

const MARIE = { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' }
const ISSUE = 'VDM_2026_7'
const DETAIL = `/issues/${ISSUE}`
const APPROVED = 'schválené znění'
const MARKED_AT = Temporal.Instant.from('2026-11-21T09:12:00Z')
const EXPORTED_AT = MARKED_AT.subtract({ minutes: 5 })
const LATER = MARKED_AT.add({ hours: 22 })
const LATEST = MARKED_AT.add({ hours: 23 })

let app: TestApp
let articleId: string
let docId: string
let editor: TestBrowser
let issueId: string

/** The article's state in the detail, once the page's own check of the Docs was answered. */
async function stateOnPage(): Promise<string> {
  let html = await (await editor.get(DETAIL)).text()
  let csrf = /name="_csrf" type="hidden" value="([^"]+)"/.exec(html)?.[1] ?? ''
  let checked = await editor.post(`${DETAIL}/doc-revisions/check`, { _csrf: csrf }, DETAIL)
  assert.equal(checked.status, 200)
  let text = textOf(await (await editor.get(DETAIL)).text())
  return text.includes('Označit novou verzi…') ? 'Upraveno po schválení' : 'Schváleno'
}

/** What the print run gave the designer: the text, or the sheet's word that it waits. */
async function printedText(): Promise<string | null> {
  let { error } = await runHandoff(app)
  assert.equal(error, null)
  let note = sheetRows(app, issueId)[0]?.[5]
  if (note === TEXT_CHANGED_NOTE) return note
  return printed(app, `article_${articleId}`)[0]?.content ?? null
}

async function assertApproved(): Promise<void> {
  assert.equal(await stateOnPage(), 'Schváleno')
  assert.equal(await printedText(), APPROVED)
}

async function assertRevised(): Promise<void> {
  assert.equal(await stateOnPage(), 'Upraveno po schválení')
  assert.equal(await printedText(), TEXT_CHANGED_NOTE)
}

describe('a suggestion in the Doc of an approved article', () => {
  beforeEach(async () => {
    app = await createTestApp()
    await seedAdmin(app, MARIE.email)
    await connectDriveAccount(app)
    ;({ issueId } = await seedPrintIssue(app, ISSUE))
    ;({ articleId, docId } = await seedArticle(app, issueId, 'Kavárna v knihovně'))
    app.drive.writeDoc(docId, APPROVED, EXPORTED_AT)
    await seedApproval(app, articleId, MARKED_AT, EXPORTED_AT)
    await keepDocContent(app, articleId, docId)
    editor = app.browser()
    await editor.signInAs(MARIE.email, MARIE.name)
  })

  afterEach(async () => {
    await app.close()
  })

  it('leaves it Schváleno and its text on the way to print', async () => {
    app.drive.suggestInDoc(docId, 'suggest.1', LATER)
    await assertApproved()
  })

  it('leaves it so once it is rejected', async () => {
    app.drive.suggestInDoc(docId, 'suggest.1', LATER)
    app.drive.rejectSuggestions(docId, LATEST)
    await assertApproved()
  })

  it('makes it Upraveno po schválení and holds its text once it is accepted', async () => {
    app.drive.suggestInDoc(docId, 'suggest.1', LATER)
    assert.equal(await stateOnPage(), 'Schváleno')
    app.drive.acceptSuggestions(docId, LATEST)
    await assertRevised()
  })

  it('hides no edit made beside it', async () => {
    app.drive.suggestInDoc(docId, 'suggest.1', LATER)
    app.drive.writeDoc(docId, 'jiné znění', LATEST)
    await assertRevised()
  })

  it('holds the text of an edit the run meets first, and the detail then knows of it', async () => {
    for (let edit of ['accept', 'write'] as const) {
      if (edit === 'accept') {
        app.drive.suggestInDoc(docId, 'suggest.1', LATER)
        app.drive.acceptSuggestions(docId, LATEST)
      } else app.drive.writeDoc(docId, 'jiné znění', LATEST)
      assert.equal(await printedText(), TEXT_CHANGED_NOTE, edit)
      let text = textOf(await (await editor.get(DETAIL)).text())
      assert.ok(text.includes('Označit novou verzi…'), edit)
      await app.database.updateMany(
        finalVersions,
        { doc_revised_at: null },
        { where: { article_id: articleId } },
      )
    }
  })

  it('counts as an edit for a version whose content was not kept', async () => {
    await app.database.updateMany(
      finalVersions,
      { doc_content_hash: null },
      { where: { article_id: articleId } },
    )
    app.drive.suggestInDoc(docId, 'suggest.1', LATER)
    await assertRevised()
  })

  it('does not bring back a text the detail found edited, on the page or in print', async () => {
    app.drive.writeDoc(docId, 'jiné znění', LATER)
    assert.equal(await stateOnPage(), 'Upraveno po schválení')
    app.drive.writeDoc(docId, APPROVED, LATEST)
    await assertRevised()
  })

  it('is no reason to print a text Google did not show whole', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    async function assertUnread(step: 'content' | 'revisions'): Promise<void> {
      app.drive.failStep(step)
      assert.equal(await stateOnPage(), 'Schváleno', 'nothing was found, so nothing is recorded')
      assert.match((await runHandoff(app)).error ?? '', /was not compared/)
      assert.deepEqual(printed(app, `article_${articleId}`), [], step)
      app.drive.heal()
    }
    app.drive.suggestInDoc(docId, 'suggest.1', LATER)
    await assertUnread('content')
    app.drive.acceptSuggestions(docId, LATEST)
    await assertUnread('revisions')
    await assertRevised()
  })
})
