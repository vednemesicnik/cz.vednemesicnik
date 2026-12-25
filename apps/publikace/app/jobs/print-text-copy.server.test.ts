import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { finalVersions } from '../data/schema.generated.ts'
import {
  TEXT_CHANGED_KEPT_NOTE,
  TEXT_CHANGED_NOTE,
  TEXT_CHANGED_OLDER_NOTE,
} from '../domain/print-sheet.ts'
import { stamp } from '../domain/time.ts'
import {
  MARKED_AT,
  printed,
  replaceVersion,
  runHandoff,
  seedPrintIssue,
  seedVersion,
  sheetRows,
} from '../seed-print.server.ts'
import { createTestApp, seedArticle, type TestApp } from '../test-app.server.ts'

const WRITTEN_AT = MARKED_AT.subtract({ hours: 1 })
/* What the Docs API writes for a picture, so the Doc cannot be compared. */
const PICTURE = '\uE907'

let app: TestApp
let issueId: string
let articleId: string
let docId: string
let versionId: string

/** The texts in the article's folder outside the bin. */
function texts(): (string | null)[] {
  return printed(app, `article_${articleId}`).map((file) => file.content)
}

function note(): unknown {
  return sheetRows(app, issueId)[0]?.[5]
}

/** The copies of the Doc that wait, in the bin or not. */
function waiting() {
  return app.drive
    .files()
    .filter((file) => file.appProperties['publikaceHandoff']?.startsWith(`waiting_${articleId}_`))
}

/** A run that has to end well, `minutes` from now. */
async function run(minutes = 0): Promise<void> {
  let { error } = await runHandoff(app, { at: Temporal.Now.instant().add({ minutes }) })
  assert.equal(error, null)
}

async function approve(content: string): Promise<void> {
  app.drive.writeDoc(docId, content, WRITTEN_AT)
  versionId = await seedVersion(app, articleId, { isApproved: true })
}

describe('the copy of an approved text', () => {
  beforeEach(async () => {
    app = await createTestApp()
    ;({ issueId } = await seedPrintIssue(app))
    ;({ articleId, docId } = await seedArticle(app, issueId, 'Kavárna v knihovně'))
  })

  afterEach(async () => {
    await app.close()
  })

  describe('of a Doc that can be compared', () => {
    beforeEach(() => approve('schválené'))

    it('is given out at once while nobody touched the Doc', async () => {
      await run()
      assert.deepEqual(texts(), ['schválené'])
    })

    it('is not made of an edit Drive does not list yet, which is no failure either', async (testContext) => {
      testContext.mock.method(console, 'error', () => {})
      app.drive.typeInDoc(docId, 'neschválené')
      await run()
      await run(1)
      assert.deepEqual(texts(), [])
      assert.equal(note(), TEXT_CHANGED_NOTE)
    })

    it('makes the run fail once Drive still lists no edit an hour later', async (testContext) => {
      testContext.mock.method(console, 'error', () => {})
      app.drive.typeInDoc(docId, 'neschválené')
      await run()
      let later = await runHandoff(app, { at: Temporal.Now.instant().add({ hours: 1 }) })
      assert.match(later.error ?? '', /Drive lists no edit of it/)
      assert.deepEqual(texts(), [])
    })

    it('is no failure when the run before the approval recorded a change of the older version', async (testContext) => {
      testContext.mock.method(console, 'error', () => {})
      await run()
      let markedAt = MARKED_AT.add({ hours: 24 })
      await app.database.update(finalVersions, versionId, { replaced_at: stamp(markedAt) })
      app.drive.writeDoc(docId, 'druhé znění', markedAt.subtract({ hours: 1 }))
      await run(60)
      assert.equal(note(), TEXT_CHANGED_KEPT_NOTE)
      let approvedAt = Temporal.Now.instant().add({ minutes: 80 })
      await seedVersion(app, articleId, { approvedAt, isApproved: true, markedAt })
      app.drive.typeInDoc(docId, 'neschválené')
      await run(120)
      assert.deepEqual(texts(), ['schválené'])
      assert.equal(note(), TEXT_CHANGED_OLDER_NOTE)
      let later = await runHandoff(app, { at: Temporal.Now.instant().add({ minutes: 180 }) })
      assert.match(later.error ?? '', /Drive lists no edit of it/)
    })

    it('goes to the bin when it has an edit made after the comparison', async () => {
      app.drive.onCall((call) => {
        if (call.endsWith(`/${docId}/copy`)) app.drive.typeInDoc(docId, 'neschválené')
      })
      await run()
      assert.deepEqual(texts(), [])
    })

    it('goes to the bin when that edit was taken back again', async () => {
      let step: 'before' | 'edited' | 'taken back' = 'before'
      app.drive.onCall((call) => {
        if (step === 'before' && call.endsWith(`/${docId}/copy`)) {
          step = 'edited'
          app.drive.typeInDoc(docId, 'neschválené')
        } else if (step === 'edited' && call.includes('/documents/')) {
          step = 'taken back'
          app.drive.typeInDoc(docId, 'schválené')
        }
      })
      await run()
      assert.equal(step, 'taken back')
      assert.deepEqual(texts(), [])
      await run()
      assert.deepEqual(texts(), ['schválené'])
    })

    it('does not stay in the folder when the Doc is not read again', async (testContext) => {
      testContext.mock.method(console, 'error', () => {})
      app.drive.onCall((call) => {
        if (call.endsWith(`/${docId}/copy`)) app.drive.failStep('content')
      })
      assert.match((await runHandoff(app)).error ?? '', /was not read again/)
      assert.deepEqual(texts(), [])
    })
  })

  describe('of a Doc that cannot be compared', () => {
    let approved = `schválené${PICTURE}`

    beforeEach(() => approve(approved))

    it('waits in the bin through runs close to each other, and is given out by a later one', async () => {
      await run()
      await run(5)
      assert.deepEqual(texts(), [])
      assert.equal(note(), '')
      assert.deepEqual(
        waiting().map((file) => file.isTrashed),
        [true],
      )
      await run(31)
      assert.deepEqual(texts(), [approved])
      let [text] = printed(app, `article_${articleId}`)
      assert.equal(text?.appProperties['publikaceHandoff'], `text_${articleId}_${versionId}`)
    })

    it('is never given out with an edit made just before it, once Drive lists the edit', async () => {
      app.drive.typeInDoc(docId, `neschválené${PICTURE}`)
      await run()
      app.drive.writeDoc(docId, `neschválené${PICTURE}`, MARKED_AT.add({ hours: 5 }))
      await run(60)
      await run(120)
      assert.deepEqual(texts(), [])
      assert.equal(note(), TEXT_CHANGED_NOTE)
    })

    it('has no edit made just before the run that gives it out', async () => {
      await run()
      app.drive.typeInDoc(docId, `neschválené${PICTURE}`)
      await run(60)
      assert.deepEqual(texts(), [approved])
    })

    it('is made again and waits again after somebody emptied the bin', async () => {
      await run()
      app.drive.remove(waiting()[0]?.id ?? '')
      await run(29)
      assert.equal(waiting().length, 1)
      assert.deepEqual(texts(), [])
    })

    it('is used by a later run when the one that made it died before the bin', async () => {
      app.drive.failStep('trash')
      assert.notEqual((await runHandoff(app)).error, null)
      app.drive.heal()
      await run(5)
      assert.deepEqual(texts(), [], 'it went to the bin meanwhile')
      await run(60)
      assert.deepEqual(texts(), [approved])
    })

    it('gives way to the copy of a newer version, which takes the older text’s place', async () => {
      await run()
      await run(60)
      let [older] = printed(app, `article_${articleId}`)
      let newer = `druhé znění${PICTURE}`
      let markedAt = MARKED_AT.add({ hours: 24 })
      app.drive.writeDoc(docId, newer, markedAt.subtract({ hours: 1 }))
      await replaceVersion(app, articleId, { markedAt, versionId })
      await run(120)
      assert.deepEqual(texts(), [approved], 'the new copy waits')
      await run(180)
      assert.deepEqual(texts(), [newer])
      assert.equal(printed(app, `article_${articleId}`)[0]?.id, older?.id, 'the link stays')
    })
  })
})
