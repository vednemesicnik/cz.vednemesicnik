import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { tryMigration } from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/**
 * `20261207120000_article_removal`: an article gains `removed_at`, and removing a created one
 * marks the issue's Evidence, as every other change of an article the record shows does.
 */

const MIGRATION = '20261207120000_article_removal'
const AT = '2026-11-20T09:00:00.000Z'

const SEED = {
  issues: [
    {
      id: 1,
      name: 'VDM_2026_5',
      name_key: 'vdm_2026_5',
      started_at: AT,
      started_by_email: 'marie@vednemesicnik.test',
      started_by_name: 'Marie Horáková',
    },
  ],
  links: [
    {
      created_at: AT,
      id: 1,
      issue_id: 1,
      key: 'k7Qm2xR4pT9a',
      kind: 'article',
    },
  ],
  articles: [
    {
      created_at: AT,
      doc_id: 'doc-a',
      folder_id: 'folder-a',
      form_key: 'form-article',
      id: 1,
      issue_id: 1,
      link_id: 1,
      meta_file_id: 'meta-a',
      name: 'Školní jídelna po roce',
      started_at: AT,
    },
  ],
}

describe('the migration for removing an article (cz.vednemesicnik.publikace#153)', () => {
  it('marks the Evidence when a created article is removed', () =>
    tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async ({ database, rows, up }) => {
      await up()
      await database.exec(sql`DELETE FROM record_marks`)

      await database.exec(sql`UPDATE articles SET removed_at = ${AT} WHERE id = 1`)
      assert.deepEqual(await rows('SELECT kind, issue_id FROM record_marks'), [
        { issue_id: 1, kind: 'evidence' },
      ])
    }))
})
