import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { tryMigration } from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/**
 * `20261205120000_issue_removal` rebuilds `issues`, which every other table of an issue refers
 * to. A database from before it keeps every row and every reference, the name stays unique among
 * the issues not removed, and the record's triggers fire on the rebuilt table as they did.
 */

const MIGRATION = '20261205120000_issue_removal'
const AT = '2026-11-20T09:00:00.000Z'

const SEED = {
  issues: [
    {
      articles_folder_id: 'folder-articles',
      completed_at: AT,
      evidence_spreadsheet_id: 'sheet-evidence',
      folder_id: 'folder-issue',
      id: 1,
      name: 'VDM_2026_5',
      name_key: 'vdm_2026_5',
      print_folder_id: 'folder-print',
      started_at: AT,
      started_by_email: 'marie@vednemesicnik.test',
      started_by_name: 'Marie Horáková',
    },
    {
      id: 2,
      name: 'VDM_2026_6',
      name_key: 'vdm_2026_6',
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
  print_handoffs: [
    {
      issue_id: 1,
      sheet_id: 'sheet-podklady',
    },
  ],
}

describe('the issue removal migration', () => {
  it('keeps every issue and every reference through the rebuilt table', () =>
    tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async ({ counts, holds, rows, up }) => {
      await up()

      assert.deepEqual(await counts(['issues', 'articles', 'print_handoffs']), {
        articles: 1,
        issues: 2,
        print_handoffs: 1,
      })
      assert.deepEqual(
        await rows(`SELECT name, folder_id, evidence_spreadsheet_id, removed_at
          FROM issues WHERE id = 1`),
        [
          {
            evidence_spreadsheet_id: 'sheet-evidence',
            folder_id: 'folder-issue',
            name: 'VDM_2026_5',
            removed_at: null,
          },
        ],
      )
      await holds()
    }))

  it('frees the name of a removed issue and keeps it taken for every other', () =>
    tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async ({ database, up }) => {
      await up()
      let insert = (id: number) =>
        database.exec(sql`INSERT INTO issues (id, name, name_key, started_at, started_by_email,
            started_by_name)
          VALUES (${id}, 'vdm_2026_6', 'vdm_2026_6', ${AT}, 'marie@vednemesicnik.test',
            'Marie Horáková')`)

      await assert.rejects(insert(3))
      await database.exec(sql`UPDATE issues SET removed_at = ${AT} WHERE id = 2`)
      await insert(3)
      await assert.rejects(insert(4))
    }))

  it('marks the Registr when a complete issue is renamed or removed, as before', () =>
    tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async ({ counts, database, rows, up }) => {
      await up()
      await database.exec(sql`DELETE FROM record_marks`)

      await database.exec(sql`UPDATE issues SET name = 'VDM_2026_7', name_key = 'vdm_2026_7'
        WHERE id = 1`)
      assert.deepEqual(await rows('SELECT kind, issue_id FROM record_marks'), [
        { issue_id: 0, kind: 'registry' },
      ])

      await database.exec(sql`DELETE FROM record_marks`)
      await database.exec(sql`UPDATE issues SET removed_at = ${AT} WHERE id = 1`)
      assert.deepEqual(await rows('SELECT kind, issue_id FROM record_marks'), [
        { issue_id: 0, kind: 'registry' },
      ])

      /* An unfinished issue has no row in the Registr, so removing it marks nothing. */
      await database.exec(sql`DELETE FROM record_marks`)
      await database.exec(sql`UPDATE issues SET removed_at = ${AT} WHERE id = 2`)
      assert.deepEqual(await counts(['record_marks']), { record_marks: 0 })

      await database.exec(sql`UPDATE issues SET folder_id = 'f', articles_folder_id = 'a',
          print_folder_id = 'p', completed_at = ${AT}
        WHERE id = 2`)
      assert.deepEqual(await rows('SELECT kind, issue_id FROM record_marks ORDER BY kind'), [
        { issue_id: 2, kind: 'evidence' },
        { issue_id: 0, kind: 'registry' },
      ])
    }))

  it('rolls back to a name unique among every issue', () =>
    tryMigration(
      MIGRATIONS_DIRECTORY,
      MIGRATION,
      SEED,
      async ({ counts, database, down, holds, rows, up }) => {
        await up()
        await database.exec(sql`UPDATE issues SET removed_at = ${AT} WHERE id = 2`)

        await down()

        assert.deepEqual(await counts(['issues']), { issues: 2 })
        assert.deepEqual(
          await rows(`SELECT name FROM pragma_table_info('issues') WHERE name = 'removed_at'`),
          [],
        )
        await assert.rejects(
          database.exec(sql`INSERT INTO issues (id, name, name_key, started_at, started_by_email,
              started_by_name)
            VALUES (3, 'VDM_2026_6', 'vdm_2026_6', ${AT}, 'marie@vednemesicnik.test',
              'Marie Horáková')`),
        )
        await holds()
      },
    ))
})
