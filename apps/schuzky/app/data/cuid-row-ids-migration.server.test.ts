import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { isRowId, newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import {
  type MigrationTrial,
  tryMigration,
} from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/**
 * `20261225120000_cuid_row_ids` rebuilds every table that has a counted row ID or refers to one,
 * with the integers turned into CUIDs. A database from before it keeps every row, every reference,
 * the order its rows were written in, the slots a waiting vote chose and the key each e-mail was
 * sent under.
 */

const MIGRATION = '20261225120000_cuid_row_ids'
const AT = '2026-12-17T09:00:00.000Z'
const LATER = '2026-12-18T09:00:00.000Z'
const ORGANISER = 'jakub.novak@vednemesicnik.test'
const MEMBER = 'eva.mala@vednemesicnik.test'
const GUEST = 'petr.host@external.test'

const COUNTED = [
  'calendar_events',
  'guest_links',
  'invitable_groups',
  'invitees',
  'limit_events',
  'notices',
  'open_links',
  'organiser_groups',
  'pending_votes',
  'slots',
  'users',
]

const EVERY_TABLE = [...COUNTED, 'event_detail_changes', 'meetings', 'people', 'votes']

/*
 * Every reference, read by what the rows say rather than by their IDs, so the same query gives
 * the same answer before the migration, after it and after its rollback.
 */
const REFERENCES = [
  `SELECT i.email, s.starts_at, v.value FROM votes v
     JOIN invitees i ON i.id = v.invitee_id JOIN slots s ON s.id = v.slot_id
     ORDER BY i.email, s.starts_at`,
  `SELECT i.email, g.token_hash FROM guest_links g JOIN invitees i ON i.id = g.invitee_id
     ORDER BY g.token_hash`,
  `SELECT n.kind, i.email, n.status FROM notices n LEFT JOIN invitees i ON i.id = n.invitee_id
     ORDER BY n.kind, i.email`,
  `SELECT p.email, o.key FROM pending_votes p JOIN open_links o ON o.id = p.open_link_id
     ORDER BY p.email`,
  `SELECT e.event_id, s.starts_at FROM calendar_events e LEFT JOIN slots s ON s.id = e.slot_id
     ORDER BY e.event_id`,
  `SELECT c.id, e.event_id FROM event_detail_changes c
     JOIN calendar_events e ON e.id = c.calendar_event_id ORDER BY c.id`,
]

/* The order the rows of each table were written in, by what they say. */
const WRITING_ORDER: Record<string, string> = {
  invitees: 'email',
  notices: 'kind',
  slots: 'starts_at',
  users: 'email',
}

const INDEXES = `SELECT name, sql FROM sqlite_schema WHERE type = 'index' AND sql IS NOT NULL
  ORDER BY name`

/* A notice's ID is in the key its e-mail was sent under, so a rollback gives each its own back. */
const NOTICE_IDS = `SELECT id, kind FROM notices ORDER BY id`

async function references(trial: MigrationTrial) {
  let found = []
  for (let query of REFERENCES) found.push(await trial.rows(query))
  return found
}

async function writingOrder(trial: MigrationTrial, orderedBy: 'id' | 'rowid') {
  let found: Record<string, unknown[]> = {}
  for (let [table, column] of Object.entries(WRITING_ORDER)) {
    found[table] = await trial.rows(`SELECT ${column} FROM ${table} ORDER BY ${orderedBy}`)
  }
  return found
}

/* The slots a waiting vote chose, by their starts, whatever the IDs in its JSON are. */
function waitingChoices(trial: MigrationTrial) {
  return trial.rows(
    `SELECT p.email, s.starts_at, choice.value FROM pending_votes p, json_each(p.choices) choice
       JOIN slots s ON s.id = choice.key
     ORDER BY p.email, s.starts_at`,
  )
}

/*
 * A row in every table. The slots and invitees were written against the order of their IDs, and
 * the notices' IDs have a gap, as a deleted one leaves it, which a rollback keeps.
 */
const SEED = {
  users: [
    { added_at: AT, admin_since: AT, display_name: 'Jakub Novák', email: ORGANISER, id: 2 },
    { added_at: LATER, admin_since: null, display_name: 'Eva Malá', email: MEMBER, id: 1 },
  ],
  organiser_groups: [
    { added_at: AT, email: 'vybor@vednemesicnik.test', id: 1, name: 'Výbor spolku' },
  ],
  invitable_groups: [{ added_at: AT, email: 'redakce@vednemesicnik.test', id: 1, name: 'Redakce' }],
  limit_events: [{ at: AT, id: 1, key: 'a1b2c3', kind: 'link-client' }],
  meetings: [
    {
      are_votes_visible: 0,
      created_at: AT,
      deadline: '2026-12-20',
      description: '',
      duration_minutes: 90,
      has_meet: 1,
      key: 'm1',
      organiser_email: ORGANISER,
      place: '',
      state: 'confirmed',
      submission_key: 'form-1',
      title: 'Redakční rada · prosinec',
    },
  ],
  slots: [
    { id: 5, meeting_key: 'm1', starts_at: '2026-12-22T18:00' },
    { id: 3, meeting_key: 'm1', starts_at: '2026-12-23T18:00' },
  ],
  people: [
    { email: ORGANISER, kind: 'domain', name: null },
    { email: MEMBER, kind: 'domain', name: null },
    { email: GUEST, kind: 'guest', name: null },
  ],
  invitees: [
    { email: ORGANISER, id: 7, meeting_key: 'm1' },
    { email: MEMBER, id: 2, meeting_key: 'm1' },
    { arrived_via: 'open-link', email: GUEST, id: 4, meeting_key: 'm1' },
  ],
  votes: [
    { invitee_id: 2, slot_id: 5, value: 'yes' },
    { invitee_id: 2, slot_id: 3, value: 'no' },
    { invitee_id: 4, slot_id: 3, value: 'maybe' },
  ],
  guest_links: [{ created_at: AT, id: 1, invitee_id: 4, token_hash: 'hash-guest' }],
  notices: [
    {
      created_at: AT,
      id: 1,
      invitee_id: 2,
      kind: 'invitation',
      meeting_key: 'm1',
      organiser_email: ORGANISER,
      status: 'sent',
    },
    {
      created_at: LATER,
      id: 3,
      invitee_id: 2,
      kind: 'reminder',
      meeting_key: 'm1',
      organiser_email: ORGANISER,
      status: 'pending',
    },
    {
      created_at: LATER,
      id: 4,
      invitee_id: null,
      kind: 'vote-confirmation',
      meeting_key: 'm1',
      organiser_email: ORGANISER,
      status: 'sent',
    },
  ],
  open_links: [{ created_at: AT, id: 1, key: 'open-key-1', meeting_key: 'm1' }],
  pending_votes: [
    {
      choices: '{"5":"yes","3":"maybe"}',
      created_at: AT,
      email: 'jana.cerna@external.test',
      id: 1,
      name: 'Jana Černá',
      open_link_id: 1,
      token_hash: 'hash-pending',
    },
  ],
  calendar_events: [
    {
      attempted_at: AT,
      calendar: 'association',
      calendar_id: 'calendar-1',
      created_at: AT,
      deleted_at: AT,
      ends_at: '2026-12-23T19:30',
      event_id: 'event1old',
      has_meet: 1,
      id: 1,
      meeting_key: 'm1',
      request_id: 'request-1',
      slot_id: 3,
      starts_at: '2026-12-23T18:00',
      status: 'created',
    },
    {
      attempted_at: LATER,
      calendar: 'association',
      calendar_id: 'calendar-1',
      created_at: LATER,
      ends_at: '2026-12-22T19:30',
      event_id: 'event2new',
      has_meet: 1,
      id: 2,
      meeting_key: 'm1',
      request_id: 'request-2',
      slot_id: 5,
      starts_at: '2026-12-22T18:00',
      status: 'created',
    },
  ],
  event_detail_changes: [
    {
      calendar_event_id: 2,
      id: '0f2c9a5e-1b4d-4c6e-9a7f-3d2e1c0b9a8f',
      sent_at: LATER,
      title: 'Redakční rada · leden',
    },
  ],
}

function trySeeded(run: (trial: MigrationTrial) => Promise<void>): Promise<void> {
  return tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, run)
}

describe('the CUID row IDs migration (#1539)', () => {
  it('keeps every row and every reference, with a CUID for every counted ID', () =>
    trySeeded(async (trial) => {
      let countsBefore = await trial.counts(EVERY_TABLE)
      let referencesBefore = await references(trial)
      let indexesBefore = await trial.rows(INDEXES)

      await trial.up()

      assert.deepEqual(await trial.counts(EVERY_TABLE), countsBefore)
      assert.deepEqual(await references(trial), referencesBefore)
      assert.deepEqual(await trial.rows(INDEXES), indexesBefore)
      for (let table of COUNTED) {
        for (let row of await trial.rows(`SELECT id FROM ${table}`)) {
          assert.ok(isRowId(row['id']), `${table}: ${String(row['id'])}`)
        }
      }
      assert.deepEqual(await trial.rows('SELECT id FROM event_detail_changes'), [
        { id: '0f2c9a5e-1b4d-4c6e-9a7f-3d2e1c0b9a8f' },
      ])
      await trial.holds()
      assert.deepEqual(
        await trial.rows("SELECT name FROM sqlite_schema WHERE type = 'trigger'"),
        [],
      )
    }))

  it('keeps the order the rows were written in for ORDER BY rowid', () =>
    trySeeded(async (trial) => {
      let before = await writingOrder(trial, 'id')
      await trial.up()
      assert.deepEqual(await writingOrder(trial, 'rowid'), before)
    }))

  it('keeps the slots a waiting vote chose', () =>
    trySeeded(async (trial) => {
      let before = await waitingChoices(trial)
      await trial.up()
      assert.deepEqual(await waitingChoices(trial), before)
      assert.equal(before.length, 2)
    }))

  it('keeps the key each e-mail was sent under', () =>
    trySeeded(async (trial) => {
      await trial.up()
      assert.deepEqual(await trial.rows('SELECT kind, mail_key FROM notices ORDER BY rowid'), [
        { kind: 'invitation', mail_key: 'm1:invitation:1' },
        { kind: 'reminder', mail_key: 'm1:reminder:3' },
        { kind: 'vote-confirmation', mail_key: 'm1:vote-confirmation:4' },
      ])
    }))

  it('refuses a row without an ID or a boolean out of 0 and 1, and still cascades', () =>
    trySeeded(async (trial) => {
      await trial.up()
      await assert.rejects(
        trial.database.exec(sql`INSERT INTO organiser_groups (email, added_at)
          VALUES ('rada@vednemesicnik.test', ${AT})`),
      )
      await assert.rejects(trial.database.exec(sql`UPDATE meetings SET has_meet = 2`))
      await assert.rejects(trial.database.exec(sql`UPDATE meetings SET are_votes_visible = 2`))
      await assert.rejects(trial.database.exec(sql`UPDATE calendar_events SET has_meet = 2`))
      await assert.rejects(trial.database.exec(sql`UPDATE calendar_events SET is_moved = 2`))

      await trial.database.exec(sql`DELETE FROM invitees WHERE email = ${MEMBER}`)
      await trial.database.exec(sql`DELETE FROM slots WHERE starts_at = '2026-12-22T18:00'`)

      assert.deepEqual(await trial.rows('SELECT value FROM votes'), [{ value: 'maybe' }])
      assert.deepEqual(await trial.rows('SELECT kind FROM notices'), [
        { kind: 'vote-confirmation' },
      ])
      assert.deepEqual(
        await trial.rows(
          'SELECT event_id, slot_id FROM calendar_events ORDER BY rowid DESC LIMIT 1',
        ),
        [{ event_id: 'event2new', slot_id: null }],
      )
    }))

  it('numbers a notice written since the migration after the ones it gives back', () =>
    trySeeded(async (trial) => {
      await trial.up()
      let id = newRowId()
      await trial.database
        .exec(sql`INSERT INTO notices (id, meeting_key, invitee_id, organiser_email, kind,
          status, created_at, mail_key)
        SELECT ${id}, 'm1', invitees.id, ${ORGANISER}, 'reminder', 'pending', ${LATER},
          ${`m1:reminder:${id}`}
        FROM invitees WHERE email = ${MEMBER}`)

      await trial.down()

      assert.deepEqual(await trial.rows(NOTICE_IDS), [
        { id: 1, kind: 'invitation' },
        { id: 3, kind: 'reminder' },
        { id: 4, kind: 'vote-confirmation' },
        { id: 5, kind: 'reminder' },
      ])
      await trial.database.exec(sql`INSERT INTO notices (meeting_key, organiser_email, kind, status,
          created_at)
        VALUES ('m1', ${ORGANISER}, 'vote-confirmation', 'sent', ${LATER})`)
      let [newest] = await trial.rows('SELECT max(id) AS id FROM notices')
      assert.equal(newest?.['id'], 6)
    }))

  it('rolls back to counted integers in the order the rows were written', () =>
    trySeeded(async (trial) => {
      let countsBefore = await trial.counts(EVERY_TABLE)
      let referencesBefore = await references(trial)
      let choicesBefore = await waitingChoices(trial)
      let indexesBefore = await trial.rows(INDEXES)
      let orderBefore = await trial.rows('SELECT starts_at FROM slots ORDER BY id')
      let noticesBefore = await trial.rows(NOTICE_IDS)
      await trial.up()

      await trial.down()

      assert.deepEqual(await trial.counts(EVERY_TABLE), countsBefore)
      assert.deepEqual(await references(trial), referencesBefore)
      assert.deepEqual(await waitingChoices(trial), choicesBefore)
      assert.deepEqual(await trial.rows(INDEXES), indexesBefore)
      assert.deepEqual(await trial.rows('SELECT starts_at FROM slots ORDER BY id'), orderBefore)
      assert.deepEqual(await trial.rows(NOTICE_IDS), noticesBefore)
      for (let row of await trial.rows('SELECT id FROM invitees')) {
        assert.equal(typeof row['id'], 'number')
      }
      await trial.holds()
    }))
})
