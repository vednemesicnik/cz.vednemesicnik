import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  type MigrationTrial,
  tryMigration,
} from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/**
 * `20261212120000_pending_votes` rebuilds `notices`, which `invitees` and `meetings` are referred
 * to from, and makes `limit_events` again. A database from before it keeps every notice and every
 * reference, and a confirmation is the one notice without an invitee.
 */

const MIGRATION = '20261212120000_pending_votes'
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
  people: [{ email: 'ondra.cerny@external.test', kind: 'guest', name: null }],
  invitees: [{ email: 'ondra.cerny@external.test', id: 1, meeting_key: 'm1' }],
  notices: [
    {
      created_at: AT,
      id: 1,
      invitee_id: 1,
      kind: 'invitation',
      meeting_key: 'm1',
      organiser_email: ORGANISER,
      status: 'sent',
    },
  ],
  open_links: [{ created_at: AT, id: 1, key: 'k'.repeat(43), meeting_key: 'm1' }],
  limit_events: [{ at: AT, key: 'abc', kind: 'link-client' }],
}

function trySeeded(run: (trial: MigrationTrial) => Promise<void>): Promise<void> {
  return tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, run)
}

describe('the pending votes migration', () => {
  it('keeps every notice and reference through the rebuilt table', () =>
    trySeeded(async (trial) => {
      await trial.up()

      assert.deepEqual(await trial.rows('SELECT id, invitee_id, kind FROM notices'), [
        { id: 1, invitee_id: 1, kind: 'invitation' },
      ])
      assert.deepEqual(await trial.counts(['limit_events']), { limit_events: 0 })
      await trial.holds()

      /* A removed invitee still takes their notices with them. */
      await trial.database.exec(sql`DELETE FROM invitees WHERE id = 1`)
      assert.deepEqual(await trial.counts(['notices']), { notices: 0 })
    }))

  it('takes a confirmation without an invitee, and no other kind without one', () =>
    trySeeded(async (trial) => {
      await trial.up()
      await trial.database.exec(sql`INSERT INTO notices (meeting_key, organiser_email, kind, status,
          created_at)
        VALUES ('m1', ${ORGANISER}, 'vote-confirmation', 'pending', ${AT})`)
      await assert.rejects(
        trial.database
          .exec(sql`INSERT INTO notices (meeting_key, organiser_email, kind, status, created_at)
          VALUES ('m1', ${ORGANISER}, 'link-again', 'pending', ${AT})`),
      )
      await trial.database.exec(
        sql`INSERT INTO limit_events (kind, key, at) VALUES ('open-client', 'a', ${AT})`,
      )
      await trial.database
        .exec(sql`INSERT INTO pending_votes (open_link_id, email, name, choices, token_hash,
          created_at)
        VALUES (1, 'klara.benesova@external.test', 'Klára', '{}', 'hash', ${AT})`)
      /* A pending vote goes with its open link. */
      await trial.database.exec(sql`DELETE FROM open_links WHERE id = 1`)
      assert.deepEqual(await trial.counts(['pending_votes']), { pending_votes: 0 })
    }))

  it('rolls back to the notices before it, dropping the confirmations and keeping the rest', () =>
    trySeeded(async (trial) => {
      await trial.up()
      await trial.database.exec(sql`INSERT INTO notices (meeting_key, organiser_email, kind, status,
          created_at)
        VALUES ('m1', ${ORGANISER}, 'vote-confirmation', 'sent', ${AT})`)

      await trial.down()

      assert.deepEqual(await trial.rows('SELECT id, kind FROM notices'), [
        { id: 1, kind: 'invitation' },
      ])
      await trial.holds()
      assert.deepEqual(
        await trial.rows(`SELECT name FROM sqlite_schema WHERE name = 'pending_votes'`),
        [],
      )
      await assert.rejects(
        trial.database.exec(
          sql`INSERT INTO limit_events (kind, key, at) VALUES ('open-client', 'a', ${AT})`,
        ),
      )
    }))
})
