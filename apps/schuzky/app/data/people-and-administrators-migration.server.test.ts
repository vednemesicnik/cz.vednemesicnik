import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  type MigrationTrial,
  tryMigration,
} from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/*
 * `20261230160000_people_and_administrators` parts `users` into who signed in and who administers, and
 * names the table of whom the meetings invite after them. A database from before it keeps everybody
 * under their ID, and every invitation its person.
 */

const MIGRATION = '20261230160000_people_and_administrators'
const AT = '2026-12-09T09:00:00.000Z'
const LATER = '2026-12-19T09:00:00.000Z'
const MARIE = 'marie.horakova@vednemesicnik.test'
const NAMESAKE = 'horakova.marie@vednemesicnik.test'
const WAITING = 'tomas.dvorak@vednemesicnik.test'
const FORMER = 'petr.svoboda@vednemesicnik.test'
/** Google gave no name of them at their sign-in, so their account has the address for it. */
const NAMELESS = 'eva.mala@vednemesicnik.test'
const GUEST = 'ondra.host@external.test'

function rowId(place: number): string {
  return `c0000000000000000000000${place}`
}

const USERS = {
  /* Administers since later than the one who has not signed in. */
  marie: {
    added_at: AT,
    admin_since: LATER,
    display_name: 'Marie Horáková',
    email: MARIE,
    id: rowId(3),
    last_signed_in_at: LATER,
  },
  waiting: {
    added_at: AT,
    admin_since: AT,
    display_name: null,
    email: WAITING,
    id: rowId(1),
    last_signed_in_at: null,
  },
  /* An administrator once, who never signed in. */
  former: {
    added_at: AT,
    admin_since: null,
    display_name: null,
    email: FORMER,
    id: rowId(4),
    last_signed_in_at: null,
  },
  namesake: {
    added_at: AT,
    admin_since: null,
    display_name: 'Marie Horáková',
    email: NAMESAKE,
    id: rowId(2),
    last_signed_in_at: LATER,
  },
  nameless: {
    added_at: AT,
    admin_since: null,
    display_name: NAMELESS,
    email: NAMELESS,
    id: rowId(7),
    last_signed_in_at: LATER,
  },
}

const SEED = {
  users: [USERS.marie, USERS.waiting, USERS.former, USERS.namesake, USERS.nameless],
  people: [
    { email: NAMESAKE, kind: 'domain', name: null },
    { email: FORMER, kind: 'domain', name: 'Petr Svoboda' },
    { email: NAMELESS, kind: 'domain', name: 'Eva Malá' },
    { email: GUEST, kind: 'guest', name: 'Ondra' },
  ],
  sessions: [
    { created_at: AT, data: '{}', email: MARIE, expires_at: LATER, id: 's-1', last_seen_at: AT },
  ],
  meetings: [
    {
      are_votes_visible: 1,
      created_at: AT,
      deadline: '2026-12-20',
      description: '',
      duration_minutes: 60,
      has_meet: 0,
      key: 'm1',
      organiser_email: NAMESAKE,
      place: '',
      state: 'voting',
      submission_key: 'form-1',
      title: 'Redakční rada',
    },
  ],
  invitees: [NAMESAKE, GUEST].map((email, place) => ({
    email,
    id: rowId(place + 5),
    meeting_key: 'm1',
  })),
}

const UNTOUCHED = ['invitees', 'meetings', 'sessions']

function tried(run: (trial: MigrationTrial) => Promise<void>): Promise<void> {
  return tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, run)
}

/** Every row of the table with its place in the order of writing. */
function contents(trial: MigrationTrial, table: string) {
  return trial.rows(`SELECT rowid AS place, * FROM ${table} ORDER BY rowid`)
}

describe('the migration of the people and the administrators', () => {
  it('keeps who signed in and who administers under their IDs, and the rest as it is', async () => {
    await tried(async (trial) => {
      let before = await Promise.all(UNTOUCHED.map((table) => contents(trial, table)))
      let invited = await contents(trial, 'people')

      await trial.up()

      await trial.holds()
      assert.deepEqual(await Promise.all(UNTOUCHED.map((table) => contents(trial, table))), before)
      assert.deepEqual(
        await contents(trial, 'invited_people'),
        /* The organiser's meetings called them by the name of their account. */
        invited.map((row) => (row.email === NAMESAKE ? { ...row, name: 'Marie Horáková' } : row)),
      )
      assert.deepEqual(await trial.rows('SELECT * FROM people ORDER BY rowid'), [
        { display_name: 'Marie Horáková', email: MARIE, first_seen_at: AT, id: USERS.marie.id },
        {
          display_name: 'Marie Horáková',
          email: NAMESAKE,
          first_seen_at: AT,
          id: USERS.namesake.id,
        },
        { display_name: NAMELESS, email: NAMELESS, first_seen_at: AT, id: USERS.nameless.id },
      ])
      assert.deepEqual(await trial.rows('SELECT * FROM administrators ORDER BY rowid'), [
        { added_at: AT, added_by: null, email: WAITING, id: USERS.waiting.id },
        { added_at: LATER, added_by: null, email: MARIE, id: USERS.marie.id },
      ])
    })
  })

  it('holds an invitation to somebody it knows', async () => {
    await tried(async (trial) => {
      await trial.up()
      await assert.rejects(trial.rows(`DELETE FROM invited_people WHERE email = '${GUEST}'`))
    })
  })

  it('rolls back to the accounts there were, but for one with nothing to say', async () => {
    await tried(async (trial) => {
      let before = await Promise.all(UNTOUCHED.map((table) => contents(trial, table)))

      await trial.up()
      await trial.down()

      await trial.holds()
      assert.deepEqual(await Promise.all(UNTOUCHED.map((table) => contents(trial, table))), before)
      assert.deepEqual(await trial.rows('SELECT * FROM people ORDER BY rowid'), [
        { email: NAMESAKE, kind: 'domain', name: 'Marie Horáková' },
        { email: FORMER, kind: 'domain', name: 'Petr Svoboda' },
        { email: NAMELESS, kind: 'domain', name: 'Eva Malá' },
        { email: GUEST, kind: 'guest', name: 'Ondra' },
      ])
      assert.deepEqual(await trial.rows('SELECT * FROM users ORDER BY rowid'), [
        { ...USERS.marie, last_signed_in_at: AT },
        { ...USERS.namesake, last_signed_in_at: AT },
        { ...USERS.nameless, last_signed_in_at: AT },
        USERS.waiting,
      ])
    })
  })
})
