import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  type MigrationTrial,
  tryMigration,
} from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/**
 * `20261225105617_drop_claim_columns`: what the Apps Script jobs claimed leaves four tables, and
 * `article_clauses.first_claimed_at` stands without a key beside it.
 */

const MIGRATION = '20261225105617_drop_claim_columns'
const AT = '2026-12-20T09:00:00.000Z'
const LATER = '2026-12-21T09:00:00.000Z'
const TABLES = [
  'article_clauses',
  'artwork_batches',
  'artworks',
  'comment_digests',
  'consent_answers',
  'print_handoffs',
]

function clause(id: string, position: number, values: Record<string, unknown> = {}) {
  return {
    article_id: 'article',
    author_email: `${id}@external.test`,
    author_name: `Jméno ${id}`,
    clause_key: `key-${id}`,
    final_version_id: 'version',
    id,
    position,
    signature: `Jméno ${id}`,
    ...values,
  }
}

function batch(id: string, tag: string, values: Record<string, unknown> = {}) {
  return {
    created_at: AT,
    form_key: `form-${id}`,
    id,
    issue_id: 'issue',
    provider_email: 'klara@external.test',
    provider_name: 'Klára Šimková',
    started_at: AT,
    tag,
    ...values,
  }
}

function answer(id: string, of: { batch_id: string } | { clause_id: string }) {
  return {
    editor_email: 'marie@vednemesicnik.test',
    editor_name: 'Marie Horáková',
    id,
    idempotency_key: `mail-${id}`,
    in_reply_to_message_id: 'message',
    reply_received_at: AT,
    reply_text: 'ok',
    started_at: AT,
    text: 'Děkujeme.',
    ...of,
  }
}

const STARTED = {
  started_at: AT,
  started_by_email: 'marie@vednemesicnik.test',
  started_by_name: 'Marie Horáková',
}

/* The IDs run against the order of writing, so a copy that lost the `rowid` shows. */
const SEED = {
  issues: [{ id: 'issue', name: 'VDM_2026_6', name_key: 'vdm_2026_6', ...STARTED }],
  links: [
    { created_at: AT, id: 'link', issue_id: 'issue', key: 'aaaaaaaaaaaa', kind: 'article' },
    {
      article_id: 'article',
      created_at: AT,
      id: 'link-artworks',
      issue_id: 'issue',
      key: 'bbbbbbbbbbbb',
      kind: 'artworks',
    },
    {
      created_at: AT,
      group_id: 'group',
      id: 'link-group',
      issue_id: 'issue',
      key: 'cccccccccccc',
      kind: 'artworks',
    },
  ],
  articles: [
    {
      form_key: 'form-article',
      id: 'article',
      issue_id: 'issue',
      link_id: 'link',
      name: 'Kavárna v knihovně',
      started_at: AT,
    },
  ],
  artwork_groups: [
    {
      form_key: 'form-group',
      id: 'group',
      issue_id: 'issue',
      name: 'Mapa obce',
      name_key: 'mapa obce',
      ...STARTED,
    },
  ],
  final_versions: [
    {
      article_id: 'article',
      attempt_key: 'attempt',
      id: 'version',
      marked_at: AT,
      marked_by_email: 'lenka@vednemesicnik.test',
      pdf_file_id: 'pdf',
      pdf_hash: 'hash',
    },
  ],
  article_clauses: [
    /* The script took and sent it. */
    clause('z-script', 1, {
      claim_key: 'run-1',
      claimed_at: AT,
      first_claimed_at: AT,
      sent_at: AT,
      state: 'sent',
    }),
    /* A run of the app took it, which writes no `claimed_at`. */
    clause('m-app', 2, {
      claim_key: 'run-2',
      first_claimed_at: LATER,
      replaces_clause_id: 'z-script',
    }),
    clause('a-waiting', 3),
  ],
  artwork_batches: [
    batch('z-batch', '20261220T100000', {
      article_id: 'article',
      claim_key: 'run-3',
      claimed_at: AT,
      link_id: 'link-artworks',
    }),
    batch('a-batch', '20261220T110000', { group_id: 'group', link_id: 'link-group' }),
  ],
  artworks: [
    {
      article_id: 'article',
      batch_id: 'z-batch',
      drive_file_id: 'file',
      form_key: 'form-z-batch',
      id: 'artwork',
      is_readable: 1,
      link_id: 'link-artworks',
      mime_type: 'image/png',
      original_name: 'mapa.png',
      position: 1,
      size: 10,
      stored_name: 'mapa.png',
      upload_key: 'upload',
      uploaded_at: AT,
    },
  ],
  consent_answers: [
    answer('to-batch', { batch_id: 'z-batch' }),
    answer('to-clause', { clause_id: 'z-script' }),
  ],
  comment_digests: [
    {
      article_id: 'article',
      claim_key: 'run-4',
      claimed_at: AT,
      reported_until: LATER,
      suggestion_hashes: '["a"]',
    },
  ],
  print_handoffs: [
    {
      claim_key: 'run-5',
      claimed_at: AT,
      filled_at: LATER,
      issue_id: 'issue',
      sheet_id: 'sheet',
    },
  ],
}

const CLAIMS = ['claim_key', 'claimed_at']

/** Every row of the tables in the order of writing, without the columns the migration drops. */
async function kept({ rows }: MigrationTrial) {
  let found: Record<string, unknown[]> = {}
  for (let table of TABLES) {
    let all = await rows(`SELECT rowid, * FROM ${table} ORDER BY rowid`)
    found[table] = all.map((row) =>
      Object.fromEntries(Object.entries(row).filter(([column]) => !CLAIMS.includes(column))),
    )
  }
  return found
}

async function claimColumns({ rows }: MigrationTrial): Promise<unknown[]> {
  return rows(`SELECT m.name || '.' || c.name AS claim
    FROM sqlite_schema AS m JOIN pragma_table_info(m.name) AS c
    WHERE m.type = 'table' AND c.name IN ('claim_key', 'claimed_at')`)
}

/** The indexes and triggers with a definition of their own, which a rebuilt table loses. */
async function indexesAndTriggers({ rows }: MigrationTrial): Promise<unknown[]> {
  return rows(`SELECT type, name, tbl_name, sql FROM sqlite_schema
    WHERE type IN ('index', 'trigger') AND sql IS NOT NULL
      AND name NOT IN ('article_clauses_by_claim', 'artwork_batches_by_claim')
    ORDER BY name`)
}

function tried(run: (trial: MigrationTrial) => Promise<void>): Promise<void> {
  return tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, run)
}

describe('the migration that drops the scripts’ claims (#1749, #1753, #1754, #1755)', () => {
  it('keeps every other value, the order of writing and every reference, up, down and up again', () =>
    tried(async (trial) => {
      let before = await kept(trial)
      assert.equal(before['article_clauses']?.length, 3)
      assert.equal((await claimColumns(trial)).length, 8)
      await trial.up()
      assert.deepEqual(await claimColumns(trial), [])
      assert.deepEqual(await kept(trial), before)
      await trial.holds()
      await trial.down()
      assert.equal((await claimColumns(trial)).length, 8)
      assert.deepEqual(await kept(trial), before)
      await trial.holds()
      await trial.up()
      assert.deepEqual(await claimColumns(trial), [])
      assert.deepEqual(await kept(trial), before)
      await trial.holds()
    }))

  it('goes back with a key only on the clauses a run took, and no claim held', () =>
    tried(async ({ database, down, rows, up }) => {
      await up()
      /* Taken since, by code that writes no key. */
      await database.exec(
        sql`UPDATE article_clauses SET first_claimed_at = ${LATER} WHERE id = 'a-waiting'`,
      )
      await database.exec(
        sql`UPDATE article_clauses SET first_claimed_at = NULL WHERE id = 'm-app'`,
      )
      await down()
      assert.deepEqual(
        await rows('SELECT id, claim_key, claimed_at FROM article_clauses ORDER BY rowid'),
        [
          { claim_key: 'key-z-script', claimed_at: null, id: 'z-script' },
          { claim_key: null, claimed_at: null, id: 'm-app' },
          { claim_key: 'key-a-waiting', claimed_at: null, id: 'a-waiting' },
        ],
      )
      for (let table of ['artwork_batches', 'comment_digests', 'print_handoffs']) {
        assert.deepEqual(
          await rows(`SELECT count(*) AS held FROM ${table}
            WHERE claim_key IS NOT NULL OR claimed_at IS NOT NULL`),
          [{ held: 0 }],
          table,
        )
      }
    }))

  it('drops the two indexes over the claims and no other index or trigger', () =>
    tried(async (trial) => {
      let before = await indexesAndTriggers(trial)
      await trial.up()
      assert.deepEqual(await indexesAndTriggers(trial), before)
      assert.deepEqual(
        await trial.rows("SELECT name FROM sqlite_schema WHERE name LIKE '%_by_claim'"),
        [],
      )
    }))

  it('leaves the triggers that mark the Evidence', () =>
    tried(async ({ database, rows, up }) => {
      await up()
      for (let change of [
        sql`UPDATE article_clauses SET author_name = 'Jiné jméno' WHERE id = 'a-waiting'`,
        sql`UPDATE artwork_batches SET mail_sent_at = ${LATER} WHERE id = 'a-batch'`,
        sql`UPDATE artworks SET author = 'Klára Šimková' WHERE id = 'artwork'`,
      ]) {
        await database.exec(sql`DELETE FROM record_marks`)
        await database.exec(change)
        assert.deepEqual(await rows('SELECT kind, issue_id FROM record_marks'), [
          { issue_id: 'issue', kind: 'evidence' },
        ])
      }
    }))
})
