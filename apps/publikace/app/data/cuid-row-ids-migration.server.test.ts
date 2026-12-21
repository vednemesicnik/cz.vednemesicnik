import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  type MigrationTrial,
  tryMigration,
} from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/**
 * `20261211120000_cuid_row_ids` rebuilds every table that has a row ID or refers to one, with
 * the counted integers turned into CUIDs. A database from before it keeps every row, every
 * reference and the order its rows were written in, and the record's triggers fire as they did.
 */

const MIGRATION = '20261211120000_cuid_row_ids'
const AT = '2026-11-20T09:00:00.000Z'
const LATER = '2026-11-21T09:00:00.000Z'

const COUNTED = [
  'access_accounts',
  'access_groups',
  'articles',
  'artwork_batches',
  'artwork_groups',
  'artworks',
  'article_clauses',
  'consent_answers',
  'final_versions',
  'issues',
  'job_runs',
  'job_starts',
  'links',
  'public_mail_log',
]

const SINGLE = ['drive_account', 'proofreaders', 'record_rewrites']

const EVERY_TABLE = [
  ...COUNTED,
  ...SINGLE,
  'article_authors',
  'comment_digests',
  'print_articles',
  'print_artworks',
  'print_group_artworks',
  'print_groups',
  'print_handoffs',
  'record_marks',
  'sessions',
]

/*
 * Every reference, read by what the rows say rather than by their IDs, so the same query gives
 * the same answer before the migration, after it and after its rollback.
 */
const REFERENCES = [
  `SELECT a.form_key, i.name, l.key FROM articles a
     JOIN issues i ON i.id = a.issue_id JOIN links l ON l.id = a.link_id ORDER BY a.form_key`,
  `SELECT a.form_key, au.position, au.email FROM article_authors au
     JOIN articles a ON a.id = au.article_id ORDER BY a.form_key, au.position`,
  `SELECT l.key, i.name, a.form_key AS article, g.form_key AS grp FROM links l
     JOIN issues i ON i.id = l.issue_id LEFT JOIN articles a ON a.id = l.article_id
     LEFT JOIN artwork_groups g ON g.id = l.group_id ORDER BY l.key`,
  `SELECT f.pdf_file_id, a.form_key, r.pdf_file_id AS replaces FROM final_versions f
     JOIN articles a ON a.id = f.article_id LEFT JOIN final_versions r ON r.id = f.replaces_version_id
     ORDER BY f.pdf_file_id`,
  `SELECT c.clause_key, f.pdf_file_id, a.form_key, r.clause_key AS replaces FROM article_clauses c
     JOIN final_versions f ON f.id = c.final_version_id JOIN articles a ON a.id = c.article_id
     LEFT JOIN article_clauses r ON r.id = c.replaces_clause_id ORDER BY c.clause_key`,
  `SELECT g.form_key, i.name FROM artwork_groups g JOIN issues i ON i.id = g.issue_id`,
  `SELECT b.form_key, i.name, a.form_key AS article, g.form_key AS grp, l.key
     FROM artwork_batches b JOIN issues i ON i.id = b.issue_id
     LEFT JOIN articles a ON a.id = b.article_id LEFT JOIN artwork_groups g ON g.id = b.group_id
     JOIN links l ON l.id = b.link_id ORDER BY b.form_key`,
  `SELECT w.upload_key, l.key, a.form_key AS article, g.form_key AS grp, b.form_key AS batch
     FROM artworks w JOIN links l ON l.id = w.link_id LEFT JOIN articles a ON a.id = w.article_id
     LEFT JOIN artwork_groups g ON g.id = w.group_id LEFT JOIN artwork_batches b ON b.id = w.batch_id
     ORDER BY w.upload_key`,
  `SELECT n.idempotency_key, b.form_key AS batch, c.clause_key FROM consent_answers n
     LEFT JOIN artwork_batches b ON b.id = n.batch_id
     LEFT JOIN article_clauses c ON c.id = n.clause_id ORDER BY n.idempotency_key`,
  `SELECT i.name, h.sheet_id FROM print_handoffs h JOIN issues i ON i.id = h.issue_id`,
  `SELECT a.form_key, i.name, f.pdf_file_id FROM print_articles p
     JOIN articles a ON a.id = p.article_id JOIN issues i ON i.id = p.issue_id
     LEFT JOIN final_versions f ON f.id = p.text_final_version_id`,
  `SELECT w.upload_key, a.form_key FROM print_artworks p
     JOIN artworks w ON w.id = p.artwork_id JOIN articles a ON a.id = p.article_id`,
  `SELECT g.form_key, i.name FROM print_groups p
     JOIN artwork_groups g ON g.id = p.group_id JOIN issues i ON i.id = p.issue_id`,
  `SELECT w.upload_key, g.form_key FROM print_group_artworks p
     JOIN artworks w ON w.id = p.artwork_id JOIN artwork_groups g ON g.id = p.group_id`,
  `SELECT a.form_key, d.reported_until FROM comment_digests d JOIN articles a ON a.id = d.article_id`,
  `SELECT m.kind, i.name FROM record_marks m LEFT JOIN issues i ON i.id = m.issue_id
     ORDER BY m.kind`,
]

/* A row in every table, with two articles written in the order opposite to their names. */
const SEED = {
  access_accounts: [
    {
      added_at: AT,
      email: 'marie@vednemesicnik.test',
      id: 1,
      is_admin: 1,
    },
  ],
  access_groups: [
    {
      added_at: AT,
      email: 'sefredakce@vednemesicnik.test',
      id: 1,
      name: 'Šéfredakce',
    },
  ],
  sessions: [
    {
      created_at: AT,
      data: '{}',
      email: 'marie@vednemesicnik.test',
      expires_at: LATER,
      id: 'session-1',
      last_seen_at: AT,
    },
  ],
  drive_account: [
    {
      connected_at: AT,
      connected_by: 'marie@vednemesicnik.test',
      email: 'publikace.app@vednemesicnik.cz',
      id: 1,
      refresh_token: 'sealed',
    },
  ],
  proofreaders: [
    {
      changed_at: AT,
      changed_by_email: 'marie@vednemesicnik.test',
      email: 'korektura@vednemesicnik.test',
      id: 1,
    },
  ],
  issues: [
    {
      articles_folder_id: 'folder-articles',
      completed_at: AT,
      folder_id: 'folder-issue',
      id: 1,
      name: 'VDM_2003_1',
      name_key: 'vdm_2003_1',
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
    {
      created_at: AT,
      group_id: 1,
      id: 3,
      issue_id: 1,
      key: 'p3Vd8nL1sQ6e',
      kind: 'artworks',
    },
  ],
  articles: [
    {
      artworks_folder_id: 'folder-b-artworks',
      created_at: AT,
      doc_id: 'doc-b',
      folder_id: 'folder-b',
      form_key: 'form-a-second',
      id: 2,
      issue_id: 1,
      licences_folder_id: 'folder-b-licences',
      link_id: 1,
      meta_file_id: 'meta-b',
      name: 'Rozhovor s ředitelkou',
      started_at: AT,
    },
    {
      artworks_folder_id: 'folder-a-artworks',
      created_at: AT,
      doc_id: 'doc-a',
      folder_id: 'folder-a',
      form_key: 'form-b-first',
      id: 1,
      issue_id: 1,
      licences_folder_id: 'folder-a-licences',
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
  artwork_groups: [
    {
      artworks_folder_id: 'folder-g-artworks',
      created_at: AT,
      folder_id: 'folder-g',
      form_key: 'form-group',
      id: 1,
      issue_id: 1,
      licences_folder_id: 'folder-g-licences',
      meta_file_id: 'meta-g',
      name: 'Mapa obce',
      name_key: 'mapa obce',
      started_at: AT,
      started_by_email: 'marie@vednemesicnik.test',
      started_by_name: 'Marie Horáková',
    },
  ],
  final_versions: [
    {
      article_id: 1,
      attempt_key: 'attempt-1',
      id: 1,
      marked_at: AT,
      marked_by_email: 'korektura@vednemesicnik.test',
      pdf_file_id: 'pdf-1',
      pdf_hash: 'hash-1',
      replaced_at: LATER,
    },
    {
      article_id: 1,
      attempt_key: 'attempt-2',
      id: 2,
      marked_at: LATER,
      marked_by_email: 'korektura@vednemesicnik.test',
      pdf_file_id: 'pdf-2',
      pdf_hash: 'hash-2',
      replaces_version_id: 1,
    },
  ],
  article_clauses: [
    {
      article_id: 1,
      author_email: 'tereza.vlkova@external.test',
      author_name: 'Tereza Vlková',
      clause_key: 'clause-1',
      final_version_id: 1,
      id: 1,
      position: 1,
      signature: 'Tereza Vlková',
    },
    {
      article_id: 1,
      author_email: 'tereza.vlkova@external.test',
      author_name: 'Tereza Vlková',
      clause_key: 'clause-2',
      final_version_id: 2,
      id: 2,
      position: 1,
      replaces_clause_id: 1,
      signature: 'Tereza Vlková',
    },
  ],
  artwork_batches: [
    {
      article_id: 1,
      created_at: AT,
      form_key: 'form-batch-article',
      id: 1,
      issue_id: 1,
      link_id: 2,
      mail_sent_at: AT,
      provider_email: 'tereza.vlkova@external.test',
      provider_name: 'Tereza Vlková',
      started_at: AT,
      tag: '20261120T100000',
    },
    {
      created_at: AT,
      form_key: 'form-batch-group',
      group_id: 1,
      id: 2,
      issue_id: 1,
      link_id: 3,
      provider_email: 'klara.simkova@external.test',
      provider_name: 'Klára Šimková',
      started_at: AT,
      tag: '20261120T110000',
    },
  ],
  artworks: [
    {
      article_id: 1,
      batch_id: 1,
      drive_file_id: 'file-1',
      form_key: 'form-page',
      id: 1,
      is_readable: 1,
      link_id: 2,
      mime_type: 'image/jpeg',
      original_name: 'jidelna.jpg',
      position: 1,
      size: 1000,
      stored_name: 'abc.jpg',
      upload_key: 'upload-1',
      uploaded_at: AT,
    },
    {
      batch_id: 2,
      drive_file_id: 'file-2',
      form_key: 'form-group-page',
      group_id: 1,
      id: 2,
      is_readable: 1,
      link_id: 3,
      mime_type: 'image/jpeg',
      original_name: 'mapa.jpg',
      position: 1,
      size: 1000,
      stored_name: 'def.jpg',
      upload_key: 'upload-2',
      uploaded_at: AT,
    },
  ],
  consent_answers: [
    {
      batch_id: 1,
      editor_email: 'marie@vednemesicnik.test',
      editor_name: 'Marie Horáková',
      id: 1,
      idempotency_key: 'answer-1',
      in_reply_to_message_id: 'message-1',
      reply_received_at: AT,
      reply_text: 'ok',
      started_at: AT,
      text: 'Děkujeme.',
    },
    {
      clause_id: 2,
      editor_email: 'marie@vednemesicnik.test',
      editor_name: 'Marie Horáková',
      id: 2,
      idempotency_key: 'answer-2',
      in_reply_to_message_id: 'message-2',
      reply_received_at: AT,
      reply_text: 'ok',
      started_at: AT,
      text: 'Děkujeme.',
    },
  ],
  print_handoffs: [
    {
      issue_id: 1,
      sheet_id: 'sheet-1',
    },
  ],
  print_articles: [
    {
      article_id: 1,
      folder_id: 'folder-print-a',
      issue_id: 1,
      text_final_version_id: 2,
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
  print_groups: [
    {
      folder_id: 'folder-print-g',
      group_id: 1,
      issue_id: 1,
    },
  ],
  print_group_artworks: [
    {
      artwork_id: 2,
      copy_file_id: 'copy-2',
      group_id: 1,
      name: 'obr-02.jpg',
    },
  ],
  comment_digests: [
    {
      article_id: 1,
      reported_until: AT,
    },
  ],
  job_runs: [
    {
      id: 1,
      interval_minutes: 10,
      job: 'artwork-replies',
      run_key: 'run-1',
      started_at: AT,
    },
  ],
  job_starts: [
    {
      id: 1,
      job: 'artwork-replies',
      requested_at: AT,
      requested_by_email: 'marie@vednemesicnik.test',
      requested_by_name: 'Marie Horáková',
      run_key: 'run-1',
      start_key: 'start-1',
    },
  ],
  public_mail_log: [
    {
      id: 1,
      kind: 'welcome',
      sent_at: AT,
    },
  ],
}

async function references({ rows }: MigrationTrial) {
  let found = []
  for (let query of REFERENCES) found.push(await rows(query))
  return found
}

function tryCuids(run: (trial: MigrationTrial) => Promise<void>): Promise<void> {
  return tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async (trial) => {
    await trial.database.exec(sql`UPDATE record_rewrites SET last_full_at = ${AT}`)
    await run(trial)
  })
}

describe('the CUID row IDs migration (#1125)', () => {
  it('keeps every row and every reference, with a CUID for every counted ID', () =>
    tryCuids(async (trial) => {
      let countsBefore = await trial.counts(EVERY_TABLE)
      let referencesBefore = await references(trial)
      assert.ok(referencesBefore.at(-1)?.length === 2)

      await trial.up()

      assert.deepEqual(await trial.counts(EVERY_TABLE), countsBefore)
      assert.deepEqual(await references(trial), referencesBefore)
      for (let table of COUNTED) {
        for (let row of await trial.rows(`SELECT id FROM ${table}`)) {
          assert.ok(isRowId(row['id']), `${table}: ${String(row['id'])}`)
        }
      }
      for (let table of SINGLE) {
        assert.deepEqual(await trial.rows(`SELECT id FROM ${table}`), [{ id: 1 }])
      }
      assert.deepEqual(
        await trial.rows(`SELECT kind, issue_id FROM record_marks WHERE kind = 'registry'`),
        [{ issue_id: '', kind: 'registry' }],
      )
      await trial.holds()
    }))

  it('keeps the order the rows were written in for ORDER BY rowid', () =>
    tryCuids(async ({ rows, up }) => {
      let before = await rows('SELECT form_key FROM articles ORDER BY id')
      await up()
      assert.deepEqual(await rows('SELECT form_key FROM articles ORDER BY rowid'), before)
    }))

  it('marks the record from the rebuilt tables, the Registr by an empty issue', () =>
    tryCuids(async ({ database, rows, up }) => {
      await up()
      let [issue] = await rows('SELECT id FROM issues')
      await database.exec(sql`DELETE FROM record_marks`)

      await database.exec(
        sql`UPDATE articles SET name = 'Jídelna po roce' WHERE form_key = 'form-b-first'`,
      )
      await database.exec(sql`UPDATE links SET revoked_at = ${LATER} WHERE key = 'k7Qm2xR4pT9a'`)

      assert.deepEqual(await rows('SELECT kind, issue_id FROM record_marks ORDER BY kind'), [
        { issue_id: String(issue?.['id']), kind: 'evidence' },
        { issue_id: '', kind: 'registry' },
      ])
    }))

  it('refuses a row without an ID', () =>
    tryCuids(async ({ database, up }) => {
      await up()
      await assert.rejects(
        database.exec(sql`INSERT INTO public_mail_log (kind, sent_at) VALUES ('welcome', ${AT})`),
      )
    }))

  it('rolls back to counted integers in the order the rows were written', () =>
    tryCuids(async (trial) => {
      let countsBefore = await trial.counts(EVERY_TABLE)
      let referencesBefore = await references(trial)
      let orderBefore = await trial.rows('SELECT form_key FROM articles ORDER BY id')
      await trial.up()

      await trial.down()

      assert.deepEqual(await trial.counts(EVERY_TABLE), countsBefore)
      assert.deepEqual(await references(trial), referencesBefore)
      assert.deepEqual(await trial.rows('SELECT form_key FROM articles ORDER BY id'), orderBefore)
      for (let row of await trial.rows('SELECT id FROM issues')) {
        assert.equal(typeof row['id'], 'number')
      }
      assert.deepEqual(
        await trial.rows(`SELECT kind, issue_id FROM record_marks WHERE kind = 'registry'`),
        [{ issue_id: 0, kind: 'registry' }],
      )
      await trial.holds()
    }))
})
