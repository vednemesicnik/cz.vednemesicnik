import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  type MigrationTrial,
  tryMigration,
} from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/**
 * `20270102120000_guest_notices` rebuilds `notices` and marks no meeting, so the release itself
 * writes to nobody.
 */

const MIGRATION = '20270102120000_guest_notices'
const AT = '2026-12-11T09:00:00.000Z'
const ORGANISER = 'jakub.novak@vednemesicnik.test'
const GUEST = 'ondra.cerny@external.test'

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
      state: 'confirmed',
      submission_key: 'form-1',
      title: 'Redakční rada · prosinec',
    },
  ],
  invited_people: [{ email: GUEST, kind: 'guest', name: null }],
  invitees: [{ email: GUEST, id: 'i1', meeting_key: 'm1' }],
  notices: [
    {
      created_at: AT,
      id: 'n1',
      invitee_id: 'i1',
      kind: 'invitation',
      mail_key: 'k1',
      meeting_key: 'm1',
      organiser_email: ORGANISER,
      status: 'sent',
    },
  ],
}

type Told = { ends: string | null; kind: string; place: string | null; starts: string | null }

async function write({ database }: MigrationTrial, id: string, told: Told): Promise<void> {
  await database.exec(sql`INSERT INTO notices (id, meeting_key, invitee_id, organiser_email, kind,
      status, created_at, mail_key, told_starts_at, told_ends_at, told_place)
    VALUES (${id}, 'm1', 'i1', ${ORGANISER}, ${told.kind}, 'sent', ${AT}, ${`mail-${id}`},
      ${told.starts}, ${told.ends}, ${told.place})`)
}

const DATE = { ends: '2026-12-21T19:30', starts: '2026-12-21T18:00' }

describe('the guest notices migration', () => {
  it('keeps the notices, marks nobody, and going back leaves out the new kinds alone', () =>
    tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async (trial) => {
      await trial.up()
      await trial.holds()
      assert.deepEqual(
        await trial.rows('SELECT id, kind, mail_key, told_starts_at, told_place FROM notices'),
        [{ id: 'n1', kind: 'invitation', mail_key: 'k1', told_place: null, told_starts_at: null }],
      )
      assert.deepEqual(await trial.rows('SELECT has_guest_news FROM meetings'), [
        { has_guest_news: 0 },
      ])

      await write(trial, 'n2', { ...DATE, kind: 'date-confirmed', place: '' })
      await write(trial, 'n3', { ...DATE, kind: 'date-dropped', place: null })
      await write(trial, 'n4', { ...DATE, kind: 'cancellation', place: null })

      await trial.down()
      assert.deepEqual(await trial.rows('SELECT id FROM notices ORDER BY rowid'), [
        { id: 'n1' },
        { id: 'n4' },
      ])
    }))

  it('refuses an e-mail that does not say what it told', () =>
    tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async (trial) => {
      await trial.up()
      for (let told of [
        { ends: null, kind: 'date-dropped', place: null, starts: null },
        { ...DATE, kind: 'meeting-changed', place: null },
        { ...DATE, ends: null, kind: 'cancellation', place: null },
      ]) {
        await assert.rejects(write(trial, 'n2', told))
      }
    }))
})
