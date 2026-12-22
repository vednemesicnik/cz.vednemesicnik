import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  type MigrationTrial,
  tryMigration,
} from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/**
 * `20261225120000_enrolment_decisions` gives an enrolment what its acceptance wrote and the history
 * an acceptance nobody confirmed. A database from before it keeps every event and every enrolment
 * under the same `rowid`, and rolls back without what only the decision holds.
 */

const MIGRATION = '20261225120000_enrolment_decisions'
const AT = '2026-12-20T09:00:00.000Z'
const MARIE = 'cmarie000000000000000000'
const JAN = 'crequestjan0000000000000'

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
  enrolment_details: [
    { id: 'cdetailsjan0000000000000', phone: '604 123 456', request_id: JAN, rowid: 2 },
  ],
  request_events: [
    {
      at: AT,
      id: 'ceventcorrected000000000',
      kind: 'corrected',
      person_id: MARIE,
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
}

function trySeeded(run: (trial: MigrationTrial) => Promise<void>): Promise<void> {
  return tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, run)
}

/** Every row the migration rebuilds, with its `rowid`. */
async function everything({ rows }: MigrationTrial) {
  return [
    await rows(
      'SELECT rowid, id, request_id, kind, mail, person_id, at FROM request_events ORDER BY rowid',
    ),
    await rows('SELECT rowid, id, request_id, phone FROM enrolment_details ORDER BY rowid'),
  ]
}

/** What an acceptance writes that Publikace confirmed at the second try. */
async function accept({ database }: MigrationTrial) {
  await database.exec(sql`INSERT INTO request_events (id, request_id, kind, person_id, at)
    VALUES ('ceventunconfirmed0000000', ${JAN}, 'unconfirmed', ${MARIE}, ${AT})`)
  await database.exec(sql`UPDATE enrolment_details
    SET attempted_at = ${AT}, outcome = 'new', roster_name = 'Jan Kovář'`)
  await database.exec(sql`INSERT INTO enrolment_roles (id, request_id, name)
    VALUES ('crole0000000000000000000', ${JAN}, 'Redaktorka/redaktor')`)
}

describe('the enrolment decisions migration (#1688)', () => {
  it('keeps every event and every enrolment', () =>
    trySeeded(async (trial) => {
      let before = await everything(trial)
      await trial.up()

      assert.deepEqual(await everything(trial), before)
      await trial.holds()
    }))

  it('takes an acceptance whole, and an earlier name with a correction only', () =>
    trySeeded(async (trial) => {
      let { database } = trial
      await trial.up()
      await assert.rejects(database.exec(sql`UPDATE enrolment_details SET outcome = 'new'`))
      await assert.rejects(
        database.exec(sql`UPDATE request_events SET previous_name = 'Jan Kovar'
          WHERE kind = 'mail_failed'`),
      )
      await accept(trial)

      await database.exec(sql`DELETE FROM requests WHERE id = ${JAN}`)

      let tables = ['enrolment_details', 'enrolment_roles', 'request_events']
      assert.deepEqual(await trial.counts(tables), {
        enrolment_details: 0,
        enrolment_roles: 0,
        request_events: 0,
      })
    }))

  it('rolls back without what only a decision holds', () =>
    trySeeded(async (trial) => {
      let before = await everything(trial)
      await trial.up()
      await accept(trial)

      await trial.down()

      assert.deepEqual(await everything(trial), before)
      await trial.holds()
    }))
})
