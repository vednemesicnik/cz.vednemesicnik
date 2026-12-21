import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { tryMigration } from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/**
 * `20261203120000_artwork_groups` rebuilds `links`, `artwork_batches` and `artworks`, the first
 * migration here that drops a table rows refer to. A database from before it keeps every row and
 * every reference, and the record's triggers fire on the rebuilt tables as they did.
 */

const MIGRATION = '20261203120000_artwork_groups'
const AT = '2026-11-20T09:00:00.000Z'

const SEED = {
  issues: [
    {
      articles_folder_id: 'folder-articles',
      completed_at: AT,
      folder_id: 'folder-issue',
      id: 1,
      name: 'VDM_2026_5',
      name_key: 'vdm_2026_5',
      print_folder_id: 'folder-print',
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
    {
      article_id: 1,
      created_at: AT,
      id: 2,
      issue_id: 1,
      key: 'w9Lc4tB2nK7d',
      kind: 'artworks',
    },
  ],
  articles: [
    {
      artworks_folder_id: 'folder-a-artworks',
      created_at: AT,
      doc_id: 'doc-a',
      folder_id: 'folder-a',
      form_key: 'form-article',
      id: 1,
      issue_id: 1,
      licences_folder_id: 'folder-a-licences',
      link_id: 1,
      meta_file_id: 'meta-a',
      name: 'Školní jídelna po roce',
      started_at: AT,
    },
  ],
  artwork_batches: [
    {
      answered_at: AT,
      answered_message_id: 'message-1',
      article_id: 1,
      created_at: AT,
      form_key: 'form-batch',
      id: 1,
      issue_id: 1,
      link_id: 2,
      mail_sent_at: AT,
      provider_email: 'tereza.vlkova@external.test',
      provider_name: 'Tereza Vlková',
      reply_message_id: 'message-1',
      reply_received_at: AT,
      started_at: AT,
      tag: '20261120T100000',
    },
  ],
  artworks: [
    {
      article_id: 1,
      author: 'Tereza Vlková',
      batch_id: 1,
      drive_file_id: 'file-1',
      form_key: 'form-page',
      id: 1,
      is_readable: 1,
      link_id: 2,
      mime_type: 'image/jpeg',
      original_name: 'jidelna-1.jpg',
      position: 1,
      size: 1000,
      source: '',
      stored_name: 'abc.jpg',
      upload_key: 'upload-1',
      uploaded_at: AT,
    },
  ],
  consent_answers: [
    {
      batch_id: 1,
      editor_email: 'marie@vednemesicnik.test',
      editor_name: 'Marie Horáková',
      idempotency_key: 'answer-1',
      in_reply_to_message_id: 'message-1',
      reply_received_at: AT,
      reply_text: 'ok',
      started_at: AT,
      text: 'Děkujeme.',
    },
  ],
  print_articles: [
    {
      article_id: 1,
      folder_id: 'folder-print-a',
      issue_id: 1,
    },
  ],
  print_artworks: [
    {
      article_id: 1,
      artwork_id: 1,
      copy_file_id: 'copy-1',
      name: 'obr-01.jpg',
    },
  ],
}

const TABLES = ['links', 'artwork_batches', 'artworks', 'consent_answers', 'print_artworks']
const SEEDED = {
  artwork_batches: 1,
  artworks: 1,
  consent_answers: 1,
  links: 2,
  print_artworks: 1,
}

describe('the artwork groups migration', () => {
  it('keeps every row and every reference through the rebuilt tables', () =>
    tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async ({ counts, holds, rows, up }) => {
      await up()

      assert.deepEqual(await counts(TABLES), SEEDED)
      await holds()
      assert.deepEqual(
        await rows(
          'SELECT article_id, group_id, answered_message_id FROM artwork_batches WHERE id = 1',
        ),
        [{ answered_message_id: 'message-1', article_id: 1, group_id: null }],
      )
    }))

  it('marks the Evidence from the rebuilt tables, as before', () =>
    tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async ({ database, rows, up }) => {
      await up()
      await database.exec(sql`DELETE FROM record_marks`)

      await database.exec(sql`UPDATE artworks SET author = 'Klára Šimková' WHERE id = 1`)
      assert.deepEqual(await rows('SELECT kind, issue_id FROM record_marks'), [
        { issue_id: 1, kind: 'evidence' },
      ])

      await database.exec(sql`DELETE FROM record_marks`)
      await database.exec(sql`UPDATE links SET revoked_at = ${AT} WHERE id = 1`)
      assert.deepEqual(await rows('SELECT kind, issue_id FROM record_marks'), [
        { issue_id: 0, kind: 'registry' },
      ])
    }))

  it('refuses a batch that belongs to both an article and a group, or to neither', () =>
    tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async ({ database, up }) => {
      await up()
      await assert.rejects(
        database.exec(sql`UPDATE artwork_batches SET article_id = NULL WHERE id = 1`),
      )
    }))

  it('rolls back to the tables before groups, dropping the groups’ rows and keeping the articles’', () =>
    tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async (trial) => {
      let { counts, database, down, holds, rows, up } = trial
      await up()
      /* A group with everything that hangs on it, which the rollback takes away first. */
      await database.exec(sql`INSERT INTO artwork_groups (id, issue_id, form_key, name, name_key,
          started_at, started_by_email, started_by_name, folder_id, artworks_folder_id,
          licences_folder_id, meta_file_id, created_at)
        VALUES (1, 1, 'form-group', 'Mapa obce k rozhovoru i reportáži', 'mapa obce k rozhovoru i reportáži', ${AT}, 'marie@vednemesicnik.test',
          'Marie Horáková', 'folder-g', 'folder-g-artworks', 'folder-g-licences', 'meta-g', ${AT})`)
      await database.exec(sql`INSERT INTO links (id, key, kind, issue_id, group_id, created_at)
        VALUES (3, 'p3Vd8nL1sQ6e', 'artworks', 1, 1, ${AT})`)
      await database.exec(sql`INSERT INTO artwork_batches (id, issue_id, group_id, link_id, form_key,
          provider_name, provider_email, tag, started_at, created_at)
        VALUES (2, 1, 1, 3, 'form-group-batch', 'Klára Šimková', 'klara.simkova@external.test',
          '20261120T110000', ${AT}, ${AT})`)
      await database.exec(sql`INSERT INTO artworks (id, link_id, group_id, form_key, upload_key,
          drive_file_id, original_name, stored_name, mime_type, size, is_readable, uploaded_at,
          batch_id, position)
        VALUES (2, 3, 1, 'form-group-page', 'upload-2', 'file-2', 'mapa-obce.jpg', 'def.jpg',
          'image/jpeg', 1000, 1, ${AT}, 2, 1)`)
      await database.exec(sql`INSERT INTO consent_answers (batch_id, in_reply_to_message_id,
          reply_received_at, reply_text, text, editor_email, editor_name, idempotency_key,
          started_at)
        VALUES (2, 'message-2', ${AT}, 'ok', 'Děkujeme.', 'marie@vednemesicnik.test',
          'Marie Horáková', 'answer-2', ${AT})`)
      await database.exec(sql`INSERT INTO print_groups (group_id, issue_id, folder_id)
        VALUES (1, 1, 'folder-print-g')`)
      await database.exec(sql`INSERT INTO print_group_artworks (artwork_id, group_id, copy_file_id, name)
        VALUES (2, 1, 'copy-2', 'obr-01.jpg')`)

      await down()

      assert.deepEqual(await counts(TABLES), SEEDED)
      await holds()
      assert.deepEqual(
        await rows(
          `SELECT name FROM sqlite_master WHERE name IN ('artwork_groups', 'print_groups')`,
        ),
        [],
      )
    }))
})
