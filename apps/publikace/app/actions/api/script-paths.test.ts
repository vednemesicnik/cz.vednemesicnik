import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createArticleStore } from '../../data/articles.server.ts'
import { seedFinalVersion } from '../../seed-approval-runs.server.ts'
import { createTestApp, seedArticle, seedIssue } from '../../test-app.server.ts'

describe('the paths of a background job in Apps Script', () => {
  it('answer 404 and take no final version from the app’s own job', async () => {
    let app = await createTestApp()
    try {
      let article = await seedArticle(app, await seedIssue(app))
      await seedFinalVersion(app, article)
      for (let path of ['claim', 'report']) {
        let response = await app.fetch(
          new Request(`http://localhost/api/v1/approvals/${path}`, {
            body: JSON.stringify({ intervalMinutes: 30 }),
            headers: { Authorization: 'Bearer anything', 'Content-Type': 'application/json' },
            method: 'POST',
          }),
        )
        assert.equal(response.status, 404)
      }
      let stored = await createArticleStore(app.database).findById(article.articleId)
      assert.equal(stored?.finalVersion?.isCancellable, true)
    } finally {
      await app.close()
    }
  })
})
