import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { tryMigration } from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/**
 * `20261206120000_article_fixes`: removing an author marks the issue's Evidence, as adding or
 * changing one does, and a batch keeps the name its request was sent under.
 */

const MIGRATION = '20261206120000_article_fixes'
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
  article_authors: [
    {
      article_id: 1,
      email: 'tereza.vlkova@external.test',
      name: 'Tereza Vlková',
      position: 1,
    },
  ],
}

describe('the migration for fixing an article (cz.vednemesicnik.publikace#152)', () => {
  it('marks the Evidence when an author of a created article is removed', () =>
    tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async ({ database, rows, up }) => {
      await up()
      await database.exec(sql`DELETE FROM record_marks`)

      await database.exec(sql`DELETE FROM article_authors WHERE article_id = 1`)
      assert.deepEqual(await rows('SELECT kind, issue_id FROM record_marks'), [
        { issue_id: 1, kind: 'evidence' },
      ])
      let columns = await rows(`SELECT name FROM pragma_table_info('artwork_batches')`)
      assert.ok(columns.some((column) => column['name'] === 'sent_holder_name'))
    }))
})
