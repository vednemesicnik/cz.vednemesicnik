import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { tryMigration } from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/**
 * `20261208120000_artwork_group_fixes`: a group gains `removed_at`, removing a created one marks
 * the issue's Evidence, and a removed group's name is free again in its issue.
 */

const MIGRATION = '20261208120000_artwork_group_fixes'
const AT = '2026-11-20T09:00:00.000Z'

const SEED = {
  issues: [
    {
      id: 1,
      name: 'VDM_2003_1',
      name_key: 'vdm_2003_1',
      started_at: AT,
      started_by_email: 'marie@vednemesicnik.test',
      started_by_name: 'Marie Horáková',
    },
  ],
  artwork_groups: [
    {
      artworks_folder_id: 'artworks-g',
      created_at: AT,
      folder_id: 'folder-g',
      form_key: 'form-group',
      id: 1,
      issue_id: 1,
      licences_folder_id: 'licences-g',
      meta_file_id: 'meta-g',
      name: 'Mapa obce',
      name_key: 'mapa obce',
      started_at: AT,
      started_by_email: 'marie@vednemesicnik.test',
      started_by_name: 'Marie Horáková',
    },
  ],
}

describe('the migration for correcting and removing an artwork group (cz.vednemesicnik.publikace#154)', () => {
  it('marks the Evidence when a created group is removed', () =>
    tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async ({ database, rows, up }) => {
      await up()
      await database.exec(sql`DELETE FROM record_marks`)

      await database.exec(sql`UPDATE artwork_groups SET removed_at = ${AT} WHERE id = 1`)
      assert.deepEqual(await rows('SELECT kind, issue_id FROM record_marks'), [
        { issue_id: 1, kind: 'evidence' },
      ])
    }))

  it('frees a removed group’s name, and keeps a live one’s taken', () =>
    tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async ({ counts, database, up }) => {
      await up()
      let insertSecond = (formKey: string) =>
        database.exec(sql`INSERT INTO artwork_groups (issue_id, form_key, name, name_key, started_at,
            started_by_email, started_by_name)
          VALUES (1, ${formKey}, 'Mapa obce', 'mapa obce', ${AT}, 'marie@vednemesicnik.test',
            'Marie Horáková')`)
      await assert.rejects(() => insertSecond('form-second'))

      await database.exec(sql`UPDATE artwork_groups SET removed_at = ${AT} WHERE id = 1`)
      await insertSecond('form-third')
      assert.deepEqual(await counts(['artwork_groups']), { artwork_groups: 2 })
    }))
})
