import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  type MigrationTrial,
  tryMigration,
} from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { sql } from 'remix/data-table'
import { loadMigrations } from 'remix/data-table/migrations/node'
import { describe, it } from 'remix/test'

import { decisionIdempotencyKey } from '../mail/decision-email.server.ts'
import { MIGRATIONS_DIRECTORY } from './database.server.ts'
import { createRequestStore } from './requests.server.ts'

/**
 * `20261221120000_cuid_row_ids` rebuilds every table that has a row ID or refers to one, with
 * the counted integers turned into CUIDs and each old ID kept as the row's `rowid`. A database
 * from before it keeps every row, every reference, the order its rows were written in, and the
 * key of a decision e-mail that may have gone before it.
 */

const MIGRATION = '20261221120000_cuid_row_ids'
const AT = '2026-12-10T09:00:00.000Z'
const LATER = '2026-12-11T09:00:00.000Z'
const EXPIRES = '2026-12-10T09:15:00.000Z'

const COUNTED = ['administrators', 'codes', 'limit_events', 'request_events', 'requests']

const EVERY_TABLE = [...COUNTED, 'request_outcomes', 'sessions']

/*
 * Every reference, read by what the rows say rather than by their IDs, so the same query gives
 * the same answer before the migration, after it and after its rollback.
 */
const REFERENCES = [
  `SELECT requests.contact_email, administrators.email FROM requests
     LEFT JOIN administrators ON administrators.id = requests.decided_by
     ORDER BY requests.contact_email`,
  `SELECT requests.contact_email, codes.code_hash FROM codes
     JOIN requests ON requests.id = codes.request_id ORDER BY codes.code_hash`,
  `SELECT requests.contact_email, request_events.kind, request_events.mail, administrators.email
     FROM request_events JOIN requests ON requests.id = request_events.request_id
     LEFT JOIN administrators ON administrators.id = request_events.administrator_id
     ORDER BY requests.contact_email, request_events.at, request_events.kind`,
]

/* The old IDs, which the rows keep as their `rowid` and get back on the rollback. */
const OLD_IDS = {
  administrators: [1, 2],
  codes: [3, 5, 9],
  limit_events: [4, 7],
  request_events: [2, 6, 8],
  requests: [2, 3, 7, 11],
}

/*
 * A row in every table: an administrator replaced by another, requests in every state (one
 * declined whose e-mail never went), two codes of one request, a decision of each kind and a
 * failed e-mail, two limit events, an outcome and a session. IDs leave gaps, as deleted rows do.
 */
const SEED = {
  administrators: [
    {
      added_at: AT,
      display_name: 'Tomáš Dvořák',
      email: 'tomas.dvorak@vednemesicnik.test',
      id: 1,
      removed_at: LATER,
    },
    {
      added_at: LATER,
      display_name: 'Marie Horáková',
      email: 'marie.horakova@vednemesicnik.test',
      id: 2,
    },
  ],
  requests: [
    {
      contact_email: 'eva.svobodova@external.test',
      created_at: AT,
      first_name: 'Eva',
      form_token_hash: 'token-eva',
      id: 11,
      kind: 'member',
      last_name: 'Svobodová',
    },
    {
      contact_email: 'petr.maly@external.test',
      created_at: AT,
      first_name: 'Petr',
      id: 3,
      kind: 'member',
      last_name: 'Malý',
      proposed_address: 'petr.maly@vednemesicnik.test',
      verified_at: AT,
    },
    {
      contact_email: 'jana.novakova@external.test',
      created_at: AT,
      decided_by: 1,
      decision_mailed_at: AT,
      done_at: AT,
      first_name: 'Jana',
      id: 2,
      kind: 'editor_in_chief',
      last_name: 'Nováková',
      verified_at: AT,
    },
    {
      contact_email: 'karel.novy@external.test',
      created_at: AT,
      decided_by: 2,
      decline_reason: 'Neznáme.',
      declined_at: LATER,
      first_name: 'Karel',
      id: 7,
      kind: 'member',
      last_name: 'Nový',
      verified_at: AT,
    },
  ],
  codes: [
    { code_hash: 'hash-first', created_at: AT, expires_at: EXPIRES, id: 3, request_id: 11 },
    { code_hash: 'hash-newest', created_at: AT, expires_at: EXPIRES, id: 9, request_id: 11 },
    {
      code_hash: 'hash-petr',
      created_at: AT,
      expires_at: EXPIRES,
      id: 5,
      request_id: 3,
      sent_at: AT,
      used_at: AT,
    },
  ],
  request_events: [
    { administrator_id: 1, at: AT, id: 2, kind: 'done', request_id: 2 },
    { administrator_id: 2, at: LATER, id: 6, kind: 'declined', request_id: 7 },
    { at: LATER, id: 8, kind: 'mail_failed', mail: 'declined', request_id: 7 },
  ],
  limit_events: [
    { at: AT, id: 4, key: 'local', kind: 'form' },
    { at: AT, id: 7, key: 'petr.maly@external.test', kind: 'code' },
  ],
  request_outcomes: [
    {
      contact_email: 'petr.maly@external.test',
      created_at: AT,
      outcome: 'sent',
      since: AT,
      token_hash: 'token-lost',
    },
  ],
  sessions: [
    {
      created_at: AT,
      data: '{}',
      email: 'marie.horakova@vednemesicnik.test',
      expires_at: LATER,
      id: 'session-1',
      last_seen_at: AT,
    },
  ],
}

function trySeeded(run: (trial: MigrationTrial) => Promise<void>): Promise<void> {
  return tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, run)
}

async function references({ rows }: MigrationTrial) {
  let found = []
  for (let query of REFERENCES) found.push(await rows(query))
  return found
}

describe('the CUID row IDs migration (#1538)', () => {
  it('keeps every row and every reference, with a CUID for every counted ID', () =>
    trySeeded(async (trial) => {
      let countsBefore = await trial.counts(EVERY_TABLE)
      let referencesBefore = await references(trial)

      await trial.up()

      assert.deepEqual(await trial.counts(EVERY_TABLE), countsBefore)
      assert.deepEqual(await references(trial), referencesBefore)
      for (let table of COUNTED) {
        for (let row of await trial.rows(`SELECT id FROM ${table}`)) {
          assert.ok(isRowId(row['id']), `${table}: ${String(row['id'])}`)
        }
      }
      await trial.holds()
    }))

  it('keeps each old ID as the rowid, so the order of writing and the newest code stand', () =>
    trySeeded(async ({ database, rows, up }) => {
      await up()

      for (let [table, ids] of Object.entries(OLD_IDS)) {
        assert.deepEqual(
          await rows(`SELECT rowid FROM ${table} ORDER BY rowid`),
          ids.map((rowid) => ({ rowid })),
          table,
        )
      }
      let [eva] = await rows(`SELECT id FROM requests WHERE first_name = 'Eva'`)
      let newest = await createRequestStore(database).currentCode(String(eva?.['id']))
      let [code] = await rows(`SELECT id FROM codes WHERE code_hash = 'hash-newest'`)
      assert.equal(newest?.id, code?.['id'])
    }))

  it('keeps the key of a decision e-mail that may have gone before it', () =>
    trySeeded(async ({ database, rows }) => {
      let keyBefore = 'zadosti-declined:7:2026-12-11T09:00:00.000Z'

      /* Through every later migration too, since the store reads today's schema. */
      await database.migrate(await loadMigrations(MIGRATIONS_DIRECTORY))

      let [karel] = await rows(`SELECT id FROM requests WHERE first_name = 'Karel'`)
      let found = await createRequestStore(database).findVerified(String(karel?.['id']))
      assert.ok(found?.decision)
      assert.equal(
        decisionIdempotencyKey({ decision: found.decision, rowid: found.rowid }),
        keyBefore,
      )
    }))

  it('refuses a row without an ID, and still deletes a request’s codes and history with it', () =>
    trySeeded(async ({ database, rows, up }) => {
      await up()
      await assert.rejects(
        database.exec(
          sql`INSERT INTO limit_events (kind, key, at) VALUES ('form', 'local', ${AT})`,
        ),
      )

      await database.exec(sql`DELETE FROM requests WHERE first_name IN ('Eva', 'Karel')`)

      assert.deepEqual(await rows('SELECT code_hash FROM codes'), [{ code_hash: 'hash-petr' }])
      assert.deepEqual(await rows('SELECT kind FROM request_events'), [{ kind: 'done' }])
    }))

  it('rolls back to the old integers', () =>
    trySeeded(async (trial) => {
      let countsBefore = await trial.counts(EVERY_TABLE)
      let referencesBefore = await references(trial)
      await trial.up()

      await trial.down()

      assert.deepEqual(await trial.counts(EVERY_TABLE), countsBefore)
      assert.deepEqual(await references(trial), referencesBefore)
      for (let [table, ids] of Object.entries(OLD_IDS)) {
        assert.deepEqual(
          await trial.rows(`SELECT id FROM ${table} ORDER BY id`),
          ids.map((id) => ({ id })),
          table,
        )
      }
      await trial.holds()
    }))
})
