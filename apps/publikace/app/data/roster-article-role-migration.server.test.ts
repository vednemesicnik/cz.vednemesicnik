import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { tryMigration } from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/** `20261222190000_roster_article_role`: one role is filled in for whoever sent an article. */

const MIGRATION = '20261222190000_roster_article_role'
const ROWS = 'SELECT id, is_preselected_for_articles AS marked FROM roster_roles ORDER BY position'

const WRITER = { id: 'writer', name: 'Redaktorka/redaktor', position: 1, web_label: 'Redakce' }
const PROOFREADER = {
  id: 'proofreader',
  name: 'Korektorka/korektor',
  position: 2,
  web_label: 'Korektura',
}

describe('the migration for the role of whoever sent an article (#1706)', () => {
  it('marks the writer and lets no second role have the mark', () =>
    tryMigration(
      MIGRATIONS_DIRECTORY,
      MIGRATION,
      { roster_roles: [WRITER, PROOFREADER] },
      async ({ database, holds, rows, up }) => {
        await up()
        assert.deepEqual(await rows(ROWS), [
          { id: 'writer', marked: 1 },
          { id: 'proofreader', marked: 0 },
        ])
        await assert.rejects(() =>
          database.exec(
            sql`UPDATE roster_roles SET is_preselected_for_articles = 1 WHERE id = 'proofreader'`,
          ),
        )
        await holds()
      },
    ))

  it('marks nothing where the writer has another name or no role stands', async () => {
    for (let roles of [[PROOFREADER], []]) {
      await tryMigration(
        MIGRATIONS_DIRECTORY,
        MIGRATION,
        { roster_roles: roles },
        async ({ rows, up }) => {
          await up()
          assert.deepEqual(
            await rows(ROWS),
            roles.map(({ id }) => ({ id, marked: 0 })),
          )
        },
      )
    }
  })

  it('goes back to the roles as they were', () =>
    tryMigration(
      MIGRATIONS_DIRECTORY,
      MIGRATION,
      { roster_roles: [WRITER] },
      async ({ down, rows, up }) => {
        await up()
        await down()
        assert.deepEqual(await rows('SELECT * FROM roster_roles'), [WRITER])
      },
    ))
})
