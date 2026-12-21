import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  type MigrationTrial,
  tryMigration,
} from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/**
 * `20261220120000_timed_notices` rebuilds `notices`: a database from before it keeps every notice,
 * and an id is never given again, since an e-mail's idempotency key is made of it.
 */

const MIGRATION = '20261220120000_timed_notices'
const AT = '2026-12-11T09:00:00.000Z'
const ORGANISER = 'jakub.novak@vednemesicnik.test'

const SEED = {
  meetings: [
    {
      are_votes_visible: 1,
      created_at: AT,
      deadline: '2026-12-20',
      description: '',
      duration_minutes: 90,
      has_meet: 0,
      key: 'm1',
      organiser_email: ORGANISER,
      place: '',
      state: 'voting',
      submission_key: 'form-1',
      title: 'Redakční rada · prosinec',
    },
  ],
  people: [{ email: ORGANISER, kind: 'domain', name: null }],
  invitees: [{ email: ORGANISER, id: 1, meeting_key: 'm1' }],
}

/* Writes a notice and answers the ID SQLite gave it. */
async function write({ database }: MigrationTrial, kind: string): Promise<number> {
  let written = await database.exec(sql`INSERT INTO notices (meeting_key, invitee_id,
      organiser_email, kind, status, created_at)
    VALUES ('m1', 1, ${ORGANISER}, ${kind}, 'pending', ${AT}) RETURNING id`)
  return Number(written.rows?.[0]?.['id'])
}

describe('the timed notices migration', () => {
  it('keeps the notices, takes the new kinds and never reuses an id', () =>
    tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async (trial) => {
      let kept = await write(trial, 'reminder')

      await trial.up()
      assert.deepEqual(await trial.rows('SELECT id, kind FROM notices'), [
        { id: kept, kind: 'reminder' },
      ])
      await trial.holds()

      let last = await write(trial, 'pick-date')
      await trial.database.exec(sql`DELETE FROM notices`)
      assert.equal(await write(trial, 'cancellation-warning'), last + 1)

      await trial.down()
      assert.deepEqual(await trial.rows('SELECT id FROM notices'), [])
    }))
})
