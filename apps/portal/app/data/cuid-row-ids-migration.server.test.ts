import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  type MigrationTrial,
  tryMigration,
} from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/**
 * `20261220120000_cuid_row_ids` rebuilds every table that has a row ID or refers to one, with
 * the counted integers turned into CUIDs. A database from before it keeps every row, every
 * reference and the order its rows were written in.
 */

const CUIDS = '20261220120000_cuid_row_ids'
const AT = '2026-12-17T09:00:00.000Z'
const LATER = '2026-12-18T09:00:00.000Z'
const MARIE = 'marie.horakova@vednemesicnik.test'

const COUNTED = ['administrators', 'guide_events', 'guides', 'links', 'sections']

const EVERY_TABLE = [...COUNTED, 'people', 'sessions']

/*
 * Every reference, read by what the rows say rather than by their IDs, so the same query gives
 * the same answer before the migration, after it and after its rollback.
 */
const REFERENCES = [
  `SELECT l.label, s.name FROM links l LEFT JOIN sections s ON s.id = l.section_id
     ORDER BY l.label`,
  `SELECT g.key, s.name FROM guides g LEFT JOIN sections s ON s.id = g.section_id ORDER BY g.key`,
  `SELECT g.key, e.kind, e.at FROM guide_events e JOIN guides g ON g.id = e.guide_id
     ORDER BY g.key, e.at, e.kind`,
]

/*
 * A row in every table, the sections' positions running against their IDs, so the order of
 * writing (their IDs) differs from the order on the page.
 */
const SEED = {
  people: [{ display_name: 'Marie Horáková', email: MARIE, last_seen_at: AT }],
  administrators: [
    { added_at: AT, added_by: null, email: MARIE, id: 1 },
    { added_at: LATER, added_by: MARIE, email: 'tomas.dvorak@vednemesicnik.test', id: 2 },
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
  sections: [
    {
      created_at: AT,
      group_email: 'sefredaktorstvo@vednemesicnik.test',
      id: 2,
      keeps_content: 1,
      name: 'Šéfredaktorstvo',
      position: 1,
    },
    {
      created_at: AT,
      group_email: 'vsichni@vednemesicnik.test',
      id: 1,
      keeps_content: 0,
      name: 'Všichni',
      position: 2,
    },
  ],
  links: [
    link({ id: 1, label: 'Plán vydání', section_id: 2, url: 'https://docs.external.test/plan' }),
    link({
      id: 2,
      label: 'Starý formulář',
      removed_at: LATER,
      section_id: 1,
      url: 'https://forms.external.test/old',
    }),
    link({ id: 3, label: 'Web', section_id: null, url: 'https://www.external.test' }),
  ],
  guides: [
    guide({
      body: '# Jak psát článek',
      id: 1,
      key: 'k1Gd5vN8rX2q',
      section_id: 2,
      title: 'Jak psát článek',
    }),
    guide({
      body: 'Text pro autory.',
      id: 2,
      key: 'p7Hs3mW9tB4c',
      section_id: null,
      title: 'Pro autory',
    }),
  ],
  guide_events: [
    { actor_email: MARIE, at: AT, guide_id: 1, id: 1, kind: 'created' },
    { actor_email: MARIE, at: LATER, guide_id: 1, id: 2, kind: 'edited' },
    { actor_email: MARIE, at: AT, guide_id: 2, id: 3, kind: 'created' },
  ],
}

function link(row: Record<string, unknown>): Record<string, unknown> {
  return { position: 1, updated_at: AT, updated_by: MARIE, ...row }
}

function guide(row: Record<string, unknown>): Record<string, unknown> {
  return { created_at: AT, updated_at: AT, updated_by: MARIE, ...row }
}

function beforeCuids(run: (trial: MigrationTrial) => Promise<void>): Promise<void> {
  return tryMigration(MIGRATIONS_DIRECTORY, CUIDS, SEED, run)
}

async function references({ rows }: MigrationTrial) {
  let found = []
  for (let query of REFERENCES) found.push(await rows(query))
  return found
}

describe('the CUID row IDs migration (#1537)', () => {
  it('keeps every row and every reference, with a CUID for every counted ID', async () => {
    await beforeCuids(async (trial) => {
      let countsBefore = await trial.counts(EVERY_TABLE)
      let referencesBefore = await references(trial)

      await trial.up()

      assert.deepEqual(await trial.counts(EVERY_TABLE), countsBefore)
      assert.deepEqual(await references(trial), referencesBefore)
      for (let table of COUNTED) {
        for (let row of await trial.rows(`SELECT id FROM ${table}`)) {
          assert.ok(isRowId(row['id']), `${table}: ${String(row['id'])}`)
        }
      }
      await trial.holds()
    })
  })

  it('keeps the order the rows were written in for ORDER BY rowid', async () => {
    await beforeCuids(async (trial) => {
      let before = await trial.rows('SELECT name FROM sections ORDER BY id')
      await trial.up()
      assert.deepEqual(await trial.rows('SELECT name FROM sections ORDER BY rowid'), before)
    })
  })

  it('refuses a row without an ID, and still deletes a guide’s events with it', async () => {
    await beforeCuids(async (trial) => {
      await trial.up()
      await assert.rejects(
        trial.rows(`INSERT INTO administrators (email, added_at)
          VALUES ('eva.mala@vednemesicnik.test', '${AT}')`),
      )

      await trial.rows(`DELETE FROM guides WHERE key = 'k1Gd5vN8rX2q'`)

      assert.deepEqual(await trial.rows('SELECT kind FROM guide_events'), [{ kind: 'created' }])
    })
  })

  it('rolls back to counted integers in the order the rows were written', async () => {
    await beforeCuids(async (trial) => {
      let countsBefore = await trial.counts(EVERY_TABLE)
      let referencesBefore = await references(trial)
      let orderBefore = await trial.rows('SELECT name FROM sections ORDER BY id')
      await trial.up()

      await trial.down()

      assert.deepEqual(await trial.counts(EVERY_TABLE), countsBefore)
      assert.deepEqual(await references(trial), referencesBefore)
      assert.deepEqual(await trial.rows('SELECT name FROM sections ORDER BY id'), orderBefore)
      for (let row of await trial.rows('SELECT id FROM links')) {
        assert.equal(typeof row['id'], 'number')
      }
      await trial.holds()
    })
  })
})
