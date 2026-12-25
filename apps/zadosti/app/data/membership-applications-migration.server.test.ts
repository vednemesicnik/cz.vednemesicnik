import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  type MigrationTrial,
  tryMigration,
} from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/**
 * `20261226120000_membership_applications` adds the application for membership with its signed
 * declaration, and the history a confirmation that did not go. A database from before it keeps
 * every event and outcome under the same `rowid`, and rolls back without the applications.
 */

const MIGRATION = '20261226120000_membership_applications'
const AT = '2026-12-20T09:00:00.000Z'
const MARIE = 'cmarie000000000000000000'
const JAN = 'crequestjan0000000000000'
const ADAM = 'crequestadam000000000000'

const SEED = {
  people: [{ email: 'marie.horakova@vednemesicnik.test', first_seen_at: AT, id: MARIE, rowid: 1 }],
  requests: [
    {
      contact_email: 'jan.kovar@external.test',
      created_at: AT,
      first_name: 'Jan',
      id: JAN,
      kind: 'enrolment',
      last_name: 'Kovář',
      rowid: 4,
      verified_at: AT,
    },
  ],
  request_events: [
    {
      at: AT,
      id: 'ceventcorrected000000000',
      kind: 'corrected',
      person_id: MARIE,
      previous_name: 'Jan Kovar',
      request_id: JAN,
      rowid: 3,
    },
    {
      at: AT,
      id: 'ceventmail00000000000000',
      kind: 'mail_failed',
      mail: 'notice',
      request_id: JAN,
      rowid: 5,
    },
  ],
  request_outcomes: [
    {
      contact_email: 'jan.kovar@external.test',
      created_at: AT,
      outcome: 'sent',
      rowid: 2,
      since: AT,
      token_hash: 'hash',
    },
  ],
}

function trySeeded(run: (trial: MigrationTrial) => Promise<void>): Promise<void> {
  return tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, run)
}

/** Every row the migration touches, with its `rowid`. */
async function everything({ rows }: MigrationTrial) {
  return [
    await rows(`SELECT rowid, id, request_id, kind, mail, person_id, previous_name, at
      FROM request_events ORDER BY rowid`),
    await rows('SELECT rowid, token_hash, contact_email FROM request_outcomes ORDER BY rowid'),
    await rows('SELECT rowid, id, kind FROM requests ORDER BY rowid'),
  ]
}

async function apply({ database }: MigrationTrial) {
  await database.exec(sql`INSERT INTO requests
      (id, kind, first_name, last_name, contact_email, created_at, verified_at)
    VALUES (${ADAM}, 'membership', 'Adam', 'Řezek', 'adam.rezek@external.test', ${AT}, ${AT})`)
  await database.exec(sql`INSERT INTO membership_details
      (id, request_id, birth_date, address, address_verified_at, application_code)
    VALUES ('cdetails0000000000000000', ${ADAM}, '2009-03-02', 'Lipová 3', ${AT}, 'VDM-ABCD-EF')`)
  await database.exec(sql`INSERT INTO membership_scans (id, request_id, type, size)
    VALUES ('cscan0000000000000000000', ${ADAM}, 'application/pdf', 1000)`)
  await database.exec(sql`INSERT INTO request_events (id, request_id, kind, mail, at)
    VALUES ('ceventreceived0000000000', ${ADAM}, 'mail_failed', 'received', ${AT})`)
  await database.exec(sql`INSERT INTO codes (id, request_id, code_hash, created_at, expires_at)
    VALUES ('ccode0000000000000000000', ${ADAM}, 'hash', ${AT}, ${AT})`)
  await database.exec(sql`INSERT INTO request_outcomes
      (token_hash, contact_email, outcome, since, application_code, created_at)
    VALUES ('another', 'adam.rezek@external.test', 'sent', ${AT}, 'VDM-ABCD-EF', ${AT})`)
}

describe('the membership applications migration (#1801)', () => {
  it('keeps every event and every outcome', () =>
    trySeeded(async (trial) => {
      let before = await everything(trial)
      await trial.up()

      assert.deepEqual(await everything(trial), before)
      await trial.holds()
    }))

  it('takes an application whole and lets it go with its request', () =>
    trySeeded(async (trial) => {
      await trial.up()
      await apply(trial)

      await trial.database.exec(sql`DELETE FROM requests WHERE id = ${ADAM}`)

      let tables = ['membership_details', 'membership_scans', 'request_events']
      assert.deepEqual(await trial.counts(tables), {
        membership_details: 0,
        membership_scans: 0,
        request_events: 2,
      })
    }))

  it('rolls back without the applications', () =>
    trySeeded(async (trial) => {
      let before = await everything(trial)
      await trial.up()
      await apply(trial)

      await trial.down()

      assert.deepEqual(await everything(trial), before)
      await trial.holds()
    }))
})
