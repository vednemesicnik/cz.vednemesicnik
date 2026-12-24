import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { stamp } from '../domain/time.ts'
import { replyToClause, seedFinalVersion, sendWaiting } from '../seed-approval-runs.server.ts'
import { createTestApp, seedArticle, seedIssue, type TestApp } from '../test-app.server.ts'
import { type ArticleStore, createArticleStore } from './articles.server.ts'
import { issues } from './schema.generated.ts'

const MARKED_AT = Temporal.Instant.from('2026-12-23T09:15:00Z')

let app: TestApp
let articleId: string
let articles: ArticleStore
let clauseKey: string
let issueId: string

describe('Poslat žádost znovu', () => {
  beforeEach(async () => {
    app = await createTestApp()
    articles = createArticleStore(app.database)
    issueId = await seedIssue(app, 'VDM_2026_6')
    let article = await seedArticle(app, issueId, 'Kavárna v knihovně', {
      at: MARKED_AT.subtract({ hours: 2 }),
    })
    articleId = article.articleId
    await seedFinalVersion(app, article, { at: MARKED_AT })
    let [clause] = await sendWaiting(app, { kind: 'sent' }, MARKED_AT.add({ minutes: 5 }))
    clauseKey = clause?.clauseKey ?? ''
  })

  afterEach(async () => {
    await app.close()
  })

  it('leaves an author who answered alone', async () => {
    assert.equal(
      await replyToClause(app, clauseKey, 'Souhlasím, jen prosím jiný podpis.'),
      'accepted',
    )
    assert.deepEqual(await articles.resendClauses(articleId, MARKED_AT), { kind: 'nothing' })
    assert.deepEqual(await sendWaiting(app), [])
  })

  it('writes nothing for another marking', async () => {
    let earlier = MARKED_AT.subtract({ minutes: 1 })
    assert.deepEqual(await articles.resendClauses(articleId, earlier), { kind: 'nothing' })
    assert.deepEqual(await sendWaiting(app), [])
  })

  it('writes nothing in a closed issue, and names it', async () => {
    await app.database.update(issues, issueId, { closed_at: stamp(MARKED_AT.add({ hours: 1 })) })
    assert.deepEqual(await articles.resendClauses(articleId, MARKED_AT), {
      issueName: 'VDM_2026_6',
      kind: 'closed',
    })
  })
})
