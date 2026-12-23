import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { tryMigration } from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/** `20261223180000_roster_email_owner`: an address belongs to one person on the roster. */

const MIGRATION = '20261223180000_roster_email_owner'
const ROWS = 'SELECT person_id, position, email FROM roster_emails ORDER BY person_id, position'

function person(id: string, isInNewsroom: boolean) {
  return {
    changed_at: '2026-12-21T09:00:00.000Z',
    changed_by_email: null,
    changed_by_name: null,
    id,
    is_in_newsroom: Number(isInNewsroom),
    joined_on: null,
    left_on: null,
    name: `Jméno ${id}`,
  }
}

function address(person_id: string, position: number, email: string) {
  return { email, person_id, position }
}

const PEOPLE = [person('eva', true), person('jan', false)]
const OWN = [
  address('eva', 1, 'eva@vednemesicnik.test'),
  address('eva', 2, 'eva@external.test'),
  address('jan', 1, 'jan@external.test'),
]
const SHARED = [...OWN, address('jan', 2, 'eva@external.test')]

describe('the migration for the one owner of an address (#1743)', () => {
  it('keeps every address and lets nobody else have it', () =>
    tryMigration(
      MIGRATIONS_DIRECTORY,
      MIGRATION,
      { roster_people: PEOPLE, roster_emails: OWN },
      async ({ database, holds, rows, up }) => {
        await up()
        assert.deepEqual(await rows(ROWS), OWN)
        await assert.rejects(() =>
          database.exec(
            sql`INSERT INTO roster_emails (person_id, position, email) VALUES ('jan', 2, 'eva@external.test')`,
          ),
        )
        await holds()
      },
    ))

  it('fails over an address two people have, and leaves the rows as they were', () =>
    tryMigration(
      MIGRATIONS_DIRECTORY,
      MIGRATION,
      { roster_people: PEOPLE, roster_emails: SHARED },
      async ({ holds, rows, up }) => {
        await assert.rejects(up)
        assert.deepEqual(await rows(ROWS), SHARED)
        await holds()
      },
    ))

  it('goes back to an address more people may have', () =>
    tryMigration(
      MIGRATIONS_DIRECTORY,
      MIGRATION,
      { roster_people: PEOPLE, roster_emails: OWN },
      async ({ database, down, rows, up }) => {
        await up()
        await down()
        await database.exec(
          sql`INSERT INTO roster_emails (person_id, position, email) VALUES ('jan', 2, 'eva@external.test')`,
        )
        assert.deepEqual(await rows(ROWS), SHARED)
      },
    ))
})
