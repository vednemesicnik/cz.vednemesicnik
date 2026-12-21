import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  type MigrationTrial,
  tryMigration,
} from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/**
 * `20261222120000_kinds_and_groups` gives every request a kind of request, moves _member_ or
 * _editor-in-chief_ to `account_role`, and makes the people who decided rows of `people`, which
 * `administrators` no longer is referred to by. A database from before it keeps every request,
 * every decision's author, the order of writing, and rolls back.
 */

const MIGRATION = '20261222120000_kinds_and_groups'
const AT = '2026-12-10T09:00:00.000Z'
const LATER = '2026-12-11T09:00:00.000Z'
const EXPIRES = '2026-12-10T09:15:00.000Z'

const MARIE_OLD = 'cmarieold00000000000000a'
const MARIE = 'cmarie000000000000000000'
const TOMAS = 'ctomas000000000000000000'

/* Who decided each request and each event, by address, so the same query reads both schemas. */
async function authorsBefore({ rows }: MigrationTrial) {
  return [
    await rows(
      `SELECT requests.contact_email, administrators.email FROM requests
         LEFT JOIN administrators ON administrators.id = requests.decided_by
         ORDER BY requests.rowid`,
    ),
    await rows(
      `SELECT request_events.kind, administrators.email FROM request_events
         LEFT JOIN administrators ON administrators.id = request_events.administrator_id
         ORDER BY request_events.rowid`,
    ),
  ]
}

async function authorsAfter({ rows }: MigrationTrial) {
  return [
    await rows(
      `SELECT requests.contact_email, people.email FROM requests
         LEFT JOIN people ON people.id = requests.decided_by ORDER BY requests.rowid`,
    ),
    await rows(
      `SELECT request_events.kind, people.email FROM request_events
         LEFT JOIN people ON people.id = request_events.person_id ORDER BY request_events.rowid`,
    ),
  ]
}

/*
 * Marie listed twice, the older row removed, as a replaced and re-listed administrator leaves her;
 * Tomáš replaced. Requests decided by each of the three rows, one waiting, one unverified with
 * a code, a failed e-mail, and rowids with gaps.
 */
const SEED = {
  administrators: [
    {
      added_at: AT,
      display_name: null,
      email: 'marie.horakova@vednemesicnik.test',
      id: MARIE_OLD,
      removed_at: AT,
      rowid: 1,
    },
    {
      added_at: AT,
      display_name: 'Tomáš Dvořák',
      email: 'tomas.dvorak@vednemesicnik.test',
      id: TOMAS,
      removed_at: LATER,
      rowid: 2,
    },
    {
      added_at: LATER,
      display_name: 'Marie Horáková',
      email: 'marie.horakova@vednemesicnik.test',
      id: MARIE,
      rowid: 3,
    },
  ],
  requests: [
    {
      contact_email: 'jana.novakova@external.test',
      created_at: AT,
      decided_by: MARIE_OLD,
      decision_mailed_at: AT,
      done_at: AT,
      first_name: 'Jana',
      id: 'crequestjana000000000000',
      kind: 'editor_in_chief',
      last_name: 'Nováková',
      rowid: 2,
      verified_at: AT,
    },
    {
      contact_email: 'karel.novy@external.test',
      created_at: AT,
      decided_by: TOMAS,
      decline_reason: 'Neznáme.',
      declined_at: LATER,
      first_name: 'Karel',
      id: 'crequestkarel00000000000',
      kind: 'member',
      last_name: 'Nový',
      rowid: 5,
      verified_at: AT,
    },
    {
      contact_email: 'petr.maly@external.test',
      created_at: AT,
      first_name: 'Petr',
      id: 'crequestpetr000000000000',
      kind: 'member',
      last_name: 'Malý',
      proposed_address: 'petr.maly@vednemesicnik.test',
      rowid: 7,
      verified_at: AT,
    },
    {
      contact_email: 'eva.svobodova@external.test',
      created_at: AT,
      first_name: 'Eva',
      form_token_hash: 'token-eva',
      id: 'crequesteva0000000000000',
      kind: 'member',
      last_name: 'Svobodová',
      rowid: 9,
    },
  ],
  codes: [
    {
      code_hash: 'hash-eva',
      created_at: AT,
      expires_at: EXPIRES,
      id: 'ccodeeva0000000000000000',
      request_id: 'crequesteva0000000000000',
    },
  ],
  request_events: [
    {
      administrator_id: MARIE_OLD,
      at: AT,
      id: 'ceventdone00000000000000',
      kind: 'done',
      request_id: 'crequestjana000000000000',
      rowid: 3,
    },
    {
      administrator_id: MARIE,
      at: AT,
      id: 'ceventcorrected000000000',
      kind: 'corrected',
      request_id: 'crequestpetr000000000000',
      rowid: 4,
    },
    {
      administrator_id: TOMAS,
      at: LATER,
      id: 'ceventdeclined0000000000',
      kind: 'declined',
      request_id: 'crequestkarel00000000000',
      rowid: 6,
    },
    {
      at: LATER,
      id: 'ceventmail00000000000000',
      kind: 'mail_failed',
      mail: 'declined',
      request_id: 'crequestkarel00000000000',
      rowid: 8,
    },
  ],
}

function trySeeded(run: (trial: MigrationTrial) => Promise<void>): Promise<void> {
  return tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, run)
}

describe('the kinds and groups migration (#1586)', () => {
  it('makes every request an account request and keeps who decided it', () =>
    trySeeded(async (trial) => {
      let before = await authorsBefore(trial)
      let roles = await trial.rows('SELECT kind FROM requests ORDER BY rowid')

      await trial.up()

      assert.deepEqual(await authorsAfter(trial), before)
      assert.deepEqual(
        await trial.rows('SELECT rowid, kind, account_role FROM requests ORDER BY rowid'),
        roles.map((row, index) => ({
          account_role: row['kind'],
          kind: 'account',
          rowid: [2, 5, 7, 9][index],
        })),
      )
      assert.deepEqual(
        (await trial.rows('SELECT rowid FROM request_events ORDER BY rowid')).map((row) =>
          Number(row['rowid']),
        ),
        [3, 4, 6, 8],
      )
      await trial.holds()
    }))

  it('makes one person of each address, under its oldest row’s ID', () =>
    trySeeded(async (trial) => {
      await trial.up()

      assert.deepEqual(
        await trial.rows('SELECT id, email, display_name FROM people ORDER BY rowid'),
        [
          {
            display_name: 'Marie Horáková',
            email: 'marie.horakova@vednemesicnik.test',
            id: MARIE_OLD,
          },
          { display_name: 'Tomáš Dvořák', email: 'tomas.dvorak@vednemesicnik.test', id: TOMAS },
        ],
      )
      assert.deepEqual(await trial.rows('SELECT count(*) AS count FROM administrators'), [
        { count: 3 },
      ])
    }))

  it('allows one waiting request per kind and address, and needs a role on an account request', () =>
    trySeeded(async (trial) => {
      let { database } = trial
      await trial.up()

      await database.exec(sql`INSERT INTO requests (id, kind, first_name, last_name, contact_email,
          created_at, verified_at)
        VALUES ('crequestother00000000000', 'other', 'Petr', 'Malý', 'petr.maly@external.test',
          ${AT}, ${AT})`)
      await assert.rejects(
        database.exec(sql`INSERT INTO requests (id, kind, first_name, last_name, contact_email,
            account_role, created_at, verified_at)
          VALUES ('crequestagain00000000000', 'account', 'Petr', 'Malý', 'petr.maly@external.test',
            'member', ${AT}, ${AT})`),
      )
      await assert.rejects(
        database.exec(sql`INSERT INTO requests (id, kind, first_name, last_name, contact_email,
            created_at)
          VALUES ('crequestnorole0000000000', 'account', 'Ida', 'Malá', 'ida.mala@external.test',
            ${AT})`),
      )
    }))

  it('rolls back, keeping who decided and dropping requests of another kind', () =>
    trySeeded(async (trial) => {
      let { database } = trial
      let before = await authorsBefore(trial)
      let requestsBefore = await trial.rows('SELECT * FROM requests ORDER BY rowid')
      await trial.up()
      await database.exec(sql`INSERT INTO people (id, email, first_seen_at)
        VALUES ('cpersonjana000000000000', 'jana.vesela@vednemesicnik.test', ${LATER})`)
      await database.exec(sql`INSERT INTO requests (id, kind, first_name, last_name, contact_email,
          created_at, verified_at)
        VALUES ('crequestother00000000000', 'other', 'Ida', 'Malá', 'ida.mala@external.test',
          ${AT}, ${AT})`)
      await database.exec(sql`INSERT INTO codes (id, request_id, code_hash, created_at, expires_at)
        VALUES ('ccodeother00000000000000', 'crequestother00000000000', 'hash-other', ${AT},
          ${EXPIRES})`)

      await trial.down()

      assert.deepEqual(await authorsBefore(trial), before)
      assert.deepEqual(await trial.rows('SELECT * FROM requests ORDER BY rowid'), requestsBefore)
      assert.deepEqual(await trial.rows('SELECT code_hash FROM codes'), [{ code_hash: 'hash-eva' }])
      assert.deepEqual(
        await trial.rows(
          `SELECT removed_at FROM administrators WHERE email = 'jana.vesela@vednemesicnik.test'`,
        ),
        [{ removed_at: LATER }],
      )
      await trial.holds()
    }))
})
