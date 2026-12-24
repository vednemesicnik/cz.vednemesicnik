import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { stamp } from '../domain/time.ts'
import { createTestApp, seedArticle, seedBatch, seedIssue } from '../test-app.server.ts'
import { approveBatch, MARKED_AT, seedVersion } from '../seed-print.server.ts'
import { testRowId } from '../test-row-id.ts'
import { createIssueStore } from './issues.server.ts'
import { type WantedIssue, createPrintHandoffStore } from './print-handoff.server.ts'
import {
  artworkBatches,
  finalVersions,
  printArticles,
  printArtworks,
  printHandoffs,
} from './schema.generated.ts'

const AT = Temporal.Instant.from('2026-11-23T05:00:00Z')

function only(issues: WantedIssue[], issueId: string): WantedIssue {
  let issue = issues.find((listed) => listed.issueId === issueId)
  if (issue === undefined) throw new Error('The issue was not listed.')
  return issue
}

describe('what the print folders should hold', () => {
  it('lists an article with its approved text, its artworks with consent, both or nothing yet', async () => {
    let app = await createTestApp()
    try {
      let issueId = await seedIssue(app)
      let byText = await seedArticle(app, issueId, 'Kavárna v knihovně')
      let byArtworks = await seedArticle(app, issueId, 'Školní jídelna po roce')
      let byBoth = await seedArticle(app, issueId, 'Proč nechodíme volit')
      let waiting = await seedArticle(app, issueId, 'Rozhovor s ředitelkou')
      let versionId = await seedVersion(app, byText.articleId, { isApproved: true })
      await seedVersion(app, byBoth.articleId, { isApproved: true })
      await seedVersion(app, waiting.articleId, { isApproved: false })
      let batch = await seedBatch(app, byArtworks, issueId, { count: 2 })
      await approveBatch(app, batch.id)
      let both = await seedBatch(app, byBoth, issueId, { count: 1 })
      await approveBatch(app, both.id)
      await seedBatch(app, waiting, issueId, { count: 1 })

      let issue = only(await createPrintHandoffStore(app.database).listOpen(AT), issueId)
      assert.equal(issue.printFolderId, 'f-VDM_2026_6-print')
      assert.deepEqual(
        issue.articles.map((article) => [
          article.name,
          article.text !== null,
          article.artworks.length,
        ]),
        [
          ['Kavárna v knihovně', true, 0],
          ['Školní jídelna po roce', false, 2],
          ['Proč nechodíme volit', true, 1],
          ['Rozhovor s ředitelkou', false, 0],
        ],
      )
      let text = issue.articles[0]?.text
      assert.equal(text?.finalVersionId, versionId)
      assert.equal(text?.isStanding, true)
      assert.equal(text?.copyTag, `text_${byText.articleId}_${versionId}`)
      assert.equal(issue.articles[1]?.artworks[0]?.copyTag.startsWith('artwork_'), true)
    } finally {
      await app.close()
    }
  })

  it('keeps the last approved version while a newer one waits, marked as not standing', async () => {
    let app = await createTestApp()
    try {
      let issueId = await seedIssue(app)
      let { articleId } = await seedArticle(app, issueId)
      let older = await seedVersion(app, articleId, {
        isApproved: true,
        replacedAt: MARKED_AT.add({ hours: 24 }),
      })
      await seedVersion(app, articleId, {
        isApproved: false,
        markedAt: MARKED_AT.add({ hours: 24 }),
      })

      let issue = only(await createPrintHandoffStore(app.database).listOpen(AT), issueId)
      assert.equal(issue.articles[0]?.text?.finalVersionId, older)
      assert.equal(issue.articles[0]?.text?.isStanding, false)
    } finally {
      await app.close()
    }
  })

  it('puts an edit a run found only on a version that stands and has none yet', async () => {
    let app = await createTestApp()
    try {
      let issueId = await seedIssue(app)
      let { articleId } = await seedArticle(app, issueId)
      let store = createPrintHandoffStore(app.database)
      let at = MARKED_AT.add({ hours: 48 })
      let earlier = MARKED_AT.add({ hours: 30 }).toString()
      let replacedAt = MARKED_AT.add({ hours: 24 })
      let replaced = await seedVersion(app, articleId, { isApproved: true, replacedAt })
      let standing = await seedVersion(app, articleId, { isApproved: true, markedAt: replacedAt })
      let recorded = async (finalVersionId: string) => {
        let report = { articles: [], groups: [], isComplete: true, issueId, sheetId: null }
        await store.record({ ...report, revisions: [{ at, finalVersionId }] }, AT)
        return (await app.database.find(finalVersions, finalVersionId))?.doc_revised_at ?? null
      }

      assert.equal(await recorded(replaced), null)
      assert.notEqual(await recorded(standing), null)
      await app.database.update(finalVersions, standing, { doc_revised_at: earlier })
      assert.equal(await recorded(standing), earlier)
      await app.database.update(finalVersions, standing, {
        cancelled_at: earlier,
        doc_revised_at: null,
      })
      assert.equal(await recorded(standing), null)
    } finally {
      await app.close()
    }
  })

  it('hands back a copy whose artwork no longer qualifies, so the job bins it', async () => {
    let app = await createTestApp()
    try {
      let issueId = await seedIssue(app)
      let article = await seedArticle(app, issueId)
      let batch = await seedBatch(app, article, issueId, { count: 1 })
      await approveBatch(app, batch.id)
      let store = createPrintHandoffStore(app.database)
      let artworkId = batch.artworks[0]?.id ?? testRowId(0)
      await store.record(
        {
          articles: [
            {
              articleId: article.articleId,
              copy: {
                artworks: [{ artworkId, fileId: 'copy-1', name: 'obr-01.jpg' }],
                folderId: 'print-article',
                isTextChanged: false,
                lastImageNumber: 1,
                textFileId: null,
                textFinalVersionId: null,
              },
            },
          ],
          groups: [],
          isComplete: true,
          issueId,
          revisions: [],
          sheetId: 'sheet-1',
        },
        AT,
      )
      await app.database.update(artworkBatches, batch.id, {
        approved_at: null,
        consent_file_id: null,
      })

      let issue = only(await store.listOpen(AT.add({ hours: 6 })), issueId)
      assert.equal(issue.sheetId, 'sheet-1')
      assert.deepEqual(issue.articles[0]?.artworks, [])
      assert.deepEqual(issue.articles[0]?.copy?.artworks, [
        { artworkId, fileId: 'copy-1', name: 'obr-01.jpg' },
      ])
    } finally {
      await app.close()
    }
  })

  it('skips a closed issue and brings it back with its copies once it is reopened', async () => {
    let app = await createTestApp()
    try {
      let issueId = await seedIssue(app)
      let article = await seedArticle(app, issueId)
      await seedVersion(app, article.articleId, { isApproved: true })
      let store = createPrintHandoffStore(app.database)
      await store.record(
        {
          articles: [
            {
              articleId: article.articleId,
              copy: {
                artworks: [],
                folderId: 'print-article',
                isTextChanged: false,
                lastImageNumber: 0,
                textFileId: 'text-copy',
                textFinalVersionId: null,
              },
            },
          ],
          groups: [],
          isComplete: true,
          issueId,
          revisions: [],
          sheetId: null,
        },
        AT,
      )
      let issues = createIssueStore(app.database)
      await issues.close(issueId, AT)
      assert.deepEqual(await store.listOpen(AT.add({ hours: 6 })), [])

      await issues.reopen(issueId)
      let issue = only(await store.listOpen(AT.add({ hours: 12 })), issueId)
      assert.equal(issue.articles[0]?.copy?.textFileId, 'text-copy')
    } finally {
      await app.close()
    }
  })

  it('leaves an issue to a run of the script that took it a moment ago', async () => {
    let app = await createTestApp()
    try {
      let issueId = await seedIssue(app)
      await seedIssue(app, 'VDM_2026_7', { isComplete: false })
      await app.database.create(printHandoffs, {
        claim_key: 'run-of-the-script',
        claimed_at: stamp(AT),
        issue_id: issueId,
      })
      let store = createPrintHandoffStore(app.database)
      assert.deepEqual(await store.listOpen(AT.add({ minutes: 5 })), [])
      assert.deepEqual(
        (await store.listOpen(AT.add({ minutes: 11 }))).map((issue) => issue.issueId),
        [issueId],
        'an unfinished issue is never listed',
      )
    } finally {
      await app.close()
    }
  })

  it('puts the issue gone through longest ago first, before all one no run got through', async () => {
    let app = await createTestApp()
    try {
      let first = await seedIssue(app)
      let second = await seedIssue(app, 'VDM_2026_7')
      let third = await seedIssue(app, 'VDM_2026_8')
      let store = createPrintHandoffStore(app.database)
      let pass = { articles: [], groups: [], isComplete: true, revisions: [], sheetId: null }
      await store.record({ ...pass, issueId: first }, AT.add({ hours: 2 }))
      await store.record({ ...pass, issueId: second }, AT.add({ hours: 1 }))
      assert.deepEqual(
        (await store.listOpen(AT.add({ hours: 3 }))).map((issue) => issue.issueId),
        [third, second, first],
      )
    } finally {
      await app.close()
    }
  })
})

describe('what a run did, written down', () => {
  it('moves the last full run to the run’s start only after a complete pass', async () => {
    let app = await createTestApp()
    try {
      let issueId = await seedIssue(app)
      let store = createPrintHandoffStore(app.database)
      assert.equal(await store.summaryOf(issueId), null)

      await store.record(
        {
          articles: [],
          groups: [],
          isComplete: false,
          issueId,
          revisions: [],
          sheetId: 'sheet-1',
        },
        AT,
      )
      assert.equal(await store.summaryOf(issueId), null, 'a pass cut short shows no count')

      await store.record(
        { articles: [], groups: [], isComplete: true, issueId, revisions: [], sheetId: null },
        AT.add({ hours: 6 }),
      )
      let summary = await store.summaryOf(issueId)
      assert.equal(summary?.filledAt.toString(), AT.add({ hours: 6 }).toString())
      assert.equal(summary?.texts, 0)
    } finally {
      await app.close()
    }
  })

  it('counts the texts and artworks copied, drops what is gone, and ignores another issue’s', async () => {
    let app = await createTestApp()
    try {
      let issueId = await seedIssue(app)
      let otherIssue = await seedIssue(app, 'VDM_2026_7')
      let article = await seedArticle(app, issueId)
      let other = await seedArticle(app, otherIssue, 'Jinde')
      let versionId = await seedVersion(app, article.articleId, { isApproved: true })
      let batch = await seedBatch(app, article, issueId, { count: 2 })
      let [first, second] = batch.artworks.map((artwork) => artwork.id)
      let store = createPrintHandoffStore(app.database)
      let copy = {
        artworks: [
          { artworkId: first ?? testRowId(0), fileId: 'copy-1', name: 'obr-01.jpg' },
          { artworkId: second ?? testRowId(0), fileId: 'copy-2', name: 'obr-02.jpg' },
        ],
        folderId: 'print-article',
        isTextChanged: false,
        lastImageNumber: 2,
        textFileId: 'text-copy',
        textFinalVersionId: versionId,
      }
      await store.record(
        {
          articles: [
            { articleId: article.articleId, copy },
            { articleId: other.articleId, copy: { ...copy, artworks: [], folderId: 'elsewhere' } },
          ],
          groups: [],
          isComplete: true,
          issueId,
          revisions: [],
          sheetId: null,
        },
        AT,
      )
      assert.deepEqual(
        { ...(await store.summaryOf(issueId)), filledAt: undefined },
        { artworks: 2, filledAt: undefined, texts: 1 },
      )
      assert.equal(await app.database.find(printArticles, { article_id: other.articleId }), null)

      await store.record(
        {
          articles: [
            {
              articleId: article.articleId,
              copy: { ...copy, artworks: copy.artworks.slice(0, 1) },
            },
          ],
          groups: [],
          isComplete: true,
          issueId,
          revisions: [],
          sheetId: null,
        },
        AT.add({ hours: 6 }),
      )
      assert.equal((await store.summaryOf(issueId))?.artworks, 1)

      await store.record(
        {
          articles: [{ articleId: article.articleId, copy: null }],
          groups: [],
          isComplete: true,
          issueId,
          revisions: [],
          sheetId: null,
        },
        AT.add({ hours: 12 }),
      )
      assert.deepEqual(
        { ...(await store.summaryOf(issueId)), filledAt: undefined },
        { artworks: 0, filledAt: undefined, texts: 0 },
      )
    } finally {
      await app.close()
    }
  })

  it('records only the article’s own artworks, the first of a duplicate', async () => {
    let app = await createTestApp()
    try {
      let issueId = await seedIssue(app)
      let article = await seedArticle(app, issueId)
      let neighbour = await seedArticle(app, issueId, 'Vedle')
      let own = await seedBatch(app, article, issueId, { count: 2 })
      let foreign = await seedBatch(app, neighbour, issueId, { count: 1 })
      let [first, second] = own.artworks.map((artwork) => artwork.id)
      let store = createPrintHandoffStore(app.database)
      await store.record(
        {
          articles: [
            {
              articleId: article.articleId,
              copy: {
                artworks: [
                  { artworkId: first ?? testRowId(0), fileId: 'copy-1', name: 'obr-01.jpg' },
                  {
                    artworkId: foreign.artworks[0]?.id ?? testRowId(0),
                    fileId: 'copy-x',
                    name: 'obr-02.jpg',
                  },
                  { artworkId: second ?? testRowId(0), fileId: 'copy-3', name: 'obr-03.jpg' },
                  { artworkId: first ?? testRowId(0), fileId: 'copy-4', name: 'obr-04.jpg' },
                ],
                folderId: 'print-article',
                isTextChanged: false,
                lastImageNumber: 4,
                textFileId: null,
                textFinalVersionId: null,
              },
            },
          ],
          groups: [],
          isComplete: true,
          issueId,
          revisions: [],
          sheetId: null,
        },
        AT,
      )
      let copies = await app.database.findMany(printArtworks, { orderBy: ['copy_file_id', 'asc'] })
      assert.deepEqual(copies, [
        {
          article_id: article.articleId,
          artwork_id: first,
          copy_file_id: 'copy-1',
          name: 'obr-01.jpg',
        },
        {
          article_id: article.articleId,
          artwork_id: second,
          copy_file_id: 'copy-3',
          name: 'obr-03.jpg',
        },
      ])
    } finally {
      await app.close()
    }
  })
})
