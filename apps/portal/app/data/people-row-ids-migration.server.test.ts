import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  type MigrationTrial,
  tryMigration,
} from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/*
 * `20261230130000_people_row_ids` rebuilds the people and the links, so that a link names a person
 * by their row. A database from before it keeps every row of every table, and each link its person.
 */

const PEOPLE_ROW_IDS = '20261230130000_people_row_ids'
const AT = '2026-12-19T09:00:00.000Z'
const LATER = '2026-12-20T09:00:00.000Z'
const MARIE = 'marie.horakova@vednemesicnik.test'
const NAMESAKE = 'horakova.marie@vednemesicnik.test'
const UNNAMED = 'oznameni@vednemesicnik.test'
/** On a link, and in no row of `people`. */
const FORGOTTEN = 'petr.svoboda@vednemesicnik.test'

const EVERY_TABLE = ['administrators', 'links', 'people', 'sections', 'sessions', 'source_answers']
const REBUILT = ['links', 'people']

const SECTION_ID = 'c00000000000000000000001'

function link(place: number, row: Record<string, unknown>): Record<string, unknown> {
  let id = `c0000000000000000000010${place}`
  return { id, position: 1, updated_at: LATER, updated_by: MARIE, version: 3, ...row }
}

/* The links stand on the page in another order than they were written in. */
const SEED = {
  people: [
    { display_name: 'Marie Horáková', email: MARIE, last_seen_at: LATER },
    { display_name: 'Marie Horáková', email: NAMESAKE, last_seen_at: AT },
    { display_name: null, email: UNNAMED, last_seen_at: AT },
  ],
  administrators: [
    { added_at: AT, added_by: null, email: MARIE, id: 'c00000000000000000000011' },
    {
      added_at: AT,
      added_by: MARIE,
      email: 'tomas.dvorak@vednemesicnik.test',
      id: 'c00000000000000000000012',
    },
  ],
  sections: [
    {
      created_at: AT,
      group_email: 'vsichni@vednemesicnik.test',
      id: SECTION_ID,
      keeps_content: 1,
      name: 'Spolek',
      position: 1,
    },
  ],
  sessions: [
    {
      created_at: AT,
      data: '{}',
      email: MARIE,
      expires_at: LATER,
      id: 'session-1',
      last_seen_at: AT,
    },
  ],
  source_answers: [{ cards: '[]', email: NAMESAKE, received_at: AT, source: 'ukoly' }],
  links: [
    link(1, {
      description: 'Úložiště spolku',
      label: 'Disk',
      position: 2,
      section_id: SECTION_ID,
      url: 'https://drive.external.test',
    }),
    link(2, {
      label: 'Plán vydání',
      section_id: SECTION_ID,
      updated_by: NAMESAKE,
      url: 'https://docs.external.test/plan',
    }),
    link(3, {
      label: 'Starý formulář',
      removed_at: LATER,
      section_id: SECTION_ID,
      updated_by: UNNAMED,
      url: 'https://forms.external.test/old',
    }),
    link(4, { label: 'Web', section_id: null, url: 'https://www.external.test' }),
  ],
}

function tried(
  run: (trial: MigrationTrial) => Promise<void>,
  links: Record<string, unknown>[] = SEED.links,
): Promise<void> {
  return tryMigration(MIGRATIONS_DIRECTORY, PEOPLE_ROW_IDS, { ...SEED, links }, run)
}

/** Every row of the tables with its place in the order of writing. */
async function contents(trial: MigrationTrial, tables: readonly string[]) {
  let found: Record<string, unknown> = {}
  for (let table of tables) {
    found[table] = await trial.rows(`SELECT rowid AS place, * FROM ${table} ORDER BY rowid`)
  }
  return found
}

describe('the people’s row IDs migration', () => {
  it('keeps every row, and only the person of a link is written another way', async () => {
    await tried(async (trial) => {
      let untouched = EVERY_TABLE.filter((table) => !REBUILT.includes(table))
      let before = await contents(trial, untouched)
      let people = await trial.rows(
        'SELECT rowid AS place, email, display_name, last_seen_at AS seen FROM people ORDER BY rowid',
      )
      let links = await trial.rows('SELECT rowid AS place, * FROM links ORDER BY rowid')

      await trial.up()

      await trial.holds()
      assert.deepEqual(await contents(trial, untouched), before)
      assert.deepEqual(
        await trial.rows(
          'SELECT rowid AS place, email, display_name, first_seen_at AS seen FROM people ORDER BY rowid',
        ),
        people,
      )
      for (let { id } of await trial.rows('SELECT id FROM people')) assert.ok(isRowId(id))

      let addresses = new Map(
        (await trial.rows('SELECT id, email FROM people')).map(({ email, id }) => [id, email]),
      )
      let now = await trial.rows('SELECT rowid AS place, * FROM links ORDER BY rowid')
      assert.deepEqual(
        now.map((row) => ({ ...row, updated_by: addresses.get(row['updated_by']) })),
        links,
      )
    })
  })

  it('rolls back to the rows there were', async () => {
    await tried(async (trial) => {
      let before = await contents(trial, EVERY_TABLE)
      await trial.up()
      await trial.down()
      await trial.holds()
      assert.deepEqual(await contents(trial, EVERY_TABLE), before)
    })
  })

  it('gives a row to somebody only a link knows', async () => {
    let forgotten = [
      link(1, { label: 'Disk', updated_by: FORGOTTEN, url: 'https://drive.external.test' }),
      link(2, {
        label: 'Web',
        updated_at: AT,
        updated_by: FORGOTTEN,
        url: 'https://www.external.test',
      }),
    ]
    await tried(async (trial) => {
      await trial.up()
      await trial.holds()
      assert.deepEqual(
        await trial.rows(`SELECT email, display_name, first_seen_at, links.label FROM people
          JOIN links ON links.updated_by = people.id ORDER BY links.label`),
        ['Disk', 'Web'].map((label) => ({
          display_name: null,
          email: FORGOTTEN,
          first_seen_at: AT,
          label,
        })),
      )
      assert.equal((await trial.counts(['people']))['people'], SEED.people.length + 1)
    }, forgotten)
  })
})
