import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  type MigrationTrial,
  tryMigration,
} from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/**
 * `20261223120000_donation_requests` lets a request of another kind than the account have no
 * person's name and tells apart the requests one address may have waiting. A database from before
 * it keeps every account request, its codes and its history under the same `rowid`, and rolls
 * back without the donations.
 */

const MIGRATION = '20261223120000_donation_requests'
const AT = '2026-12-20T09:00:00.000Z'
const MARIE = 'cmarie000000000000000000'

const SEED = {
  people: [{ email: 'marie.horakova@vednemesicnik.test', first_seen_at: AT, id: MARIE, rowid: 1 }],
  requests: [
    {
      account_role: 'editor_in_chief',
      contact_email: 'karel.novy@external.test',
      created_at: AT,
      decided_by: MARIE,
      decline_reason: 'Neznáme.',
      declined_at: AT,
      first_name: 'Karel',
      id: 'crequestkarel00000000000',
      kind: 'account',
      last_name: 'Nový',
      rowid: 4,
      verified_at: AT,
    },
    {
      account_role: 'member',
      contact_email: 'petr.maly@external.test',
      created_at: AT,
      first_name: 'Petr',
      form_token_hash: 'token-petr',
      id: 'crequestpetr000000000000',
      kind: 'account',
      last_name: 'Malý',
      rowid: 7,
    },
  ],
  codes: [
    {
      code_hash: 'hash-petr',
      created_at: AT,
      expires_at: '2026-12-20T09:15:00.000Z',
      id: 'ccodepetr000000000000000',
      request_id: 'crequestpetr000000000000',
    },
  ],
  request_events: [
    {
      at: AT,
      id: 'ceventdeclined0000000000',
      kind: 'declined',
      person_id: MARIE,
      request_id: 'crequestkarel00000000000',
      rowid: 3,
    },
    {
      at: AT,
      id: 'ceventmail00000000000000',
      kind: 'mail_failed',
      mail: 'declined',
      request_id: 'crequestkarel00000000000',
      rowid: 5,
    },
  ],
}

function trySeeded(run: (trial: MigrationTrial) => Promise<void>): Promise<void> {
  return tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, run)
}

/** Every row the migration rebuilds or refers to, with its `rowid`. */
async function everything({ rows }: MigrationTrial) {
  return [
    await rows(
      `SELECT rowid, id, kind, first_name, last_name, contact_email, account_role, form_token_hash,
         verified_at, declined_at, decline_reason, decided_by FROM requests ORDER BY rowid`,
    ),
    await rows('SELECT rowid, * FROM request_events ORDER BY rowid'),
    await rows('SELECT * FROM codes'),
  ]
}

/** A company's waiting request, which has no person's name. */
async function addDonation({ database }: MigrationTrial, id: string, scope: string) {
  await database.exec(sql`INSERT INTO requests (id, kind, scope, contact_email, created_at,
      verified_at)
    VALUES (${id}, 'donation', ${scope}, 'papirna@external.test', ${AT}, ${AT})`)
}

describe('the donation requests migration (#1587)', () => {
  it('keeps every account request, its codes and its history', () =>
    trySeeded(async (trial) => {
      let before = await everything(trial)
      await trial.up()

      assert.deepEqual(await everything(trial), before)
      assert.deepEqual(await trial.rows('SELECT DISTINCT scope FROM requests'), [{ scope: '' }])
      await trial.holds()
    }))

  it('takes one waiting request per scope, and an account request only with a name', () =>
    trySeeded(async (trial) => {
      let { database } = trial
      await trial.up()

      await addDonation(trial, 'crequestfirst00000000000', '2025 12345679')
      await addDonation(trial, 'crequestsecond0000000000', '2024 12345679')
      await assert.rejects(addDonation(trial, 'crequestagain00000000000', '2025 12345679'))
      await assert.rejects(
        database.exec(sql`INSERT INTO requests (id, kind, contact_email, account_role, created_at)
          VALUES ('crequestnoname0000000000', 'account', 'ida.mala@external.test', 'member', ${AT})`),
      )
    }))

  it('deletes the donor and the accounts with the request', () =>
    trySeeded(async (trial) => {
      let { database } = trial
      await trial.up()
      await addDonation(trial, 'crequestfirst00000000000', '2025 12345679')
      await database.exec(sql`INSERT INTO donation_details (id, request_id, year, donor_type,
          company_name, company_number, street, postal_code, city)
        VALUES ('cdetails0000000000000000', 'crequestfirst00000000000', 2025, 'company',
          'Papírna U Řeky, s. r. o.', '12345679', 'Nábřežní 3', '37001', 'České Budějovice')`)
      await database.exec(sql`INSERT INTO donation_accounts (id, request_id, account)
        VALUES ('caccount0000000000000000', 'crequestfirst00000000000', '1234567899/0800')`)

      await database.exec(sql`DELETE FROM requests WHERE kind = 'donation'`)

      assert.deepEqual(await trial.rows('SELECT id FROM donation_details'), [])
      assert.deepEqual(await trial.rows('SELECT id FROM donation_accounts'), [])
    }))

  it('rolls back, dropping the donations', () =>
    trySeeded(async (trial) => {
      let { database } = trial
      let before = await everything(trial)
      await trial.up()
      await addDonation(trial, 'crequestfirst00000000000', '2025 12345679')
      await database.exec(sql`INSERT INTO request_events (id, request_id, kind, mail, at)
        VALUES ('ceventended0000000000000', 'crequestfirst00000000000', 'mail_failed', 'ended',
          ${AT})`)

      await trial.down()

      assert.deepEqual(await everything(trial), before)
      await trial.holds()
    }))
})
