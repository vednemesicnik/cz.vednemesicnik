import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { tryMigration } from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { rawSql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/** `20261223120000_activity_rounds`: when each person was last known to be in the newsroom. */

const MIGRATION = '20261223120000_activity_rounds'

const person = (id: string, isInNewsroom = 1) => ({
  changed_at: '2026-12-22T09:00:00.000Z',
  id,
  is_in_newsroom: isInNewsroom,
  joined_on: '2024-09-01',
  left_on: isInNewsroom === 1 ? null : '2026-12-23',
  name: `Osoba ${id}`,
})
const enrolment = (id: string, personId: string | null, acceptedAt: string) => ({
  accepted_at: acceptedAt,
  id,
  outcome: 'member',
  person_id: personId,
  request_id: `request-${id}`,
})

const SEED = {
  roster_people: [person('accepted'), person('added'), person('former', 0), person('summer')],
  roster_enrolments: [
    enrolment('first', 'accepted', '2026-12-22T10:00:00.000Z'),
    /* Half past midnight in Prague. */
    enrolment('second', 'accepted', '2026-12-22T23:30:00.000Z'),
    enrolment('third', 'former', '2026-12-22T10:00:00.000Z'),
    /* Half past midnight in Prague, in summer time. */
    enrolment('fourth', 'summer', '2027-04-10T22:30:00.000Z'),
    enrolment('erased', null, '2026-12-23T10:00:00.000Z'),
  ],
  roster_removals: [{ id: 'gone', removed_at: '2026-12-23T11:00:00.000Z' }],
}

const TABLES = ['roster_people', 'roster_enrolments', 'roster_removals']

describe('the migration for the activity question (#1732)', () => {
  it('takes the last acceptance of each person as the day they were known to be in', () =>
    tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async ({ counts, holds, rows, up }) => {
      let before = await counts(TABLES)
      await up()
      assert.deepEqual(await rows('SELECT id, confirmed_on FROM roster_people ORDER BY rowid'), [
        { confirmed_on: '2026-12-23', id: 'accepted' },
        { confirmed_on: null, id: 'added' },
        { confirmed_on: '2026-12-22', id: 'former' },
        { confirmed_on: '2027-04-11', id: 'summer' },
      ])
      assert.deepEqual(await counts(TABLES), before)
      assert.deepEqual(await counts(['activity_rounds', 'activity_notices']), {
        activity_notices: 0,
        activity_rounds: 0,
      })
      await holds()
    }))

  it('keeps one round a person for each day rounds begin on, one open, and erases them with them', () =>
    tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async ({ counts, database, up }) => {
      await up()
      let run = (statement: string) => database.exec(rawSql(statement))
      await run(`INSERT INTO activity_rounds (id, person_id, begins_on, contributions_since)
        VALUES ('one', 'added', '2027-03-01', '2027-02-01')`)
      await run(`INSERT INTO activity_notices (id, round_id, step, email, written_at)
        VALUES ('mail', 'one', 'question', 'a@external.test', '2027-09-01T07:00:00.000Z')`)
      let next = `INSERT INTO activity_rounds (id, person_id, begins_on, contributions_since)
        VALUES ('next', 'added', '2027-09-01', '2027-02-01')`
      await assert.rejects(() => run(next))
      await assert.rejects(() => run(`UPDATE activity_rounds SET outcome = 'left'`))
      await run(`UPDATE activity_rounds
        SET outcome = 'confirmed', ended_at = '2027-03-10T08:00:00.000Z'`)
      await assert.rejects(() =>
        run(`INSERT INTO activity_rounds (id, person_id, begins_on, contributions_since)
          VALUES ('two', 'added', '2027-03-01', '2027-02-01')`),
      )
      await run(next)
      await assert.rejects(() =>
        run(`INSERT INTO activity_notices (id, round_id, step, email, written_at)
          VALUES ('again', 'one', 'question', 'a@external.test', '2027-09-02T07:00:00.000Z')`),
      )
      await run(`DELETE FROM roster_people WHERE id = 'added'`)
      assert.deepEqual(await counts(['activity_rounds', 'activity_notices']), {
        activity_notices: 0,
        activity_rounds: 0,
      })
    }))

  it('goes back to the roster as it was', () =>
    tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async ({ down, holds, rows, up }) => {
      let before = await rows('SELECT * FROM roster_people ORDER BY rowid')
      await up()
      await down()
      assert.deepEqual(await rows('SELECT * FROM roster_people ORDER BY rowid'), before)
      await holds()
    }))
})
