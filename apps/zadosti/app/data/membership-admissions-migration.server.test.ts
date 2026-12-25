import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  type MigrationTrial,
  tryMigration,
} from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/**
 * `20261228120000_membership_admissions` adds the admissions under way and the history a recording
 * Google refused. A database from before it keeps every event under the same `rowid`, and rolls
 * back without the admissions.
 */

const MIGRATION = '20261228120000_membership_admissions'
const AT = '2026-12-20T09:00:00.000Z'
const MARIE = 'cmarie000000000000000000'
const ADAM = 'crequestadam000000000000'

const SEED = {
  people: [{ email: 'marie.horakova@vednemesicnik.test', first_seen_at: AT, id: MARIE, rowid: 1 }],
  requests: [
    {
      contact_email: 'adam.rezek@external.test',
      created_at: AT,
      first_name: 'Adam',
      id: ADAM,
      kind: 'membership',
      last_name: 'Řezek',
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
      previous_name: 'Adam Rezek',
      request_id: ADAM,
      rowid: 3,
    },
    {
      at: AT,
      id: 'ceventmail00000000000000',
      kind: 'mail_failed',
      mail: 'received',
      request_id: ADAM,
      rowid: 5,
    },
  ],
}

function trySeeded(run: (trial: MigrationTrial) => Promise<void>): Promise<void> {
  return tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, run)
}

function events({ rows }: MigrationTrial) {
  return rows(`SELECT rowid, id, request_id, kind, mail, person_id, previous_name, at
    FROM request_events ORDER BY rowid`)
}

async function admit({ database }: MigrationTrial) {
  await database.exec(sql`INSERT INTO membership_admissions
      (id, request_id, person_id, decided_on, started_at, drive_file_id, row_mark, attempted_at,
        is_unanswered)
    VALUES ('cadmission00000000000000', ${ADAM}, ${MARIE}, '2026-12-19', ${AT}, 'file', 7, ${AT}, 1)`)
  await database.exec(sql`INSERT INTO request_events (id, request_id, kind, person_id, at)
    VALUES ('ceventrefused00000000000', ${ADAM}, 'refused', ${MARIE}, ${AT})`)
}

describe('the membership admissions migration (#1808)', () => {
  it('keeps every event', () =>
    trySeeded(async (trial) => {
      let before = await events(trial)
      await trial.up()

      assert.deepEqual(await events(trial), before)
      await trial.holds()
    }))

  it('lets an admission go with its application', () =>
    trySeeded(async (trial) => {
      await trial.up()
      await admit(trial)

      await trial.database.exec(sql`DELETE FROM requests WHERE id = ${ADAM}`)

      assert.deepEqual(await trial.counts(['membership_admissions', 'request_events']), {
        membership_admissions: 0,
        request_events: 0,
      })
    }))

  it('rolls back without the admissions and what was refused', () =>
    trySeeded(async (trial) => {
      let before = await events(trial)
      await trial.up()
      await admit(trial)

      await trial.down()

      assert.deepEqual(await events(trial), before)
      await trial.holds()
    }))
})
