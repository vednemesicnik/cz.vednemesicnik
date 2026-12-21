import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { withMigrations } from '../fixtures/migrations-folder.ts'
import { roundTripDepartures } from './round-trip.server.ts'

const NOTES = {
  down: 'DROP TABLE notes;',
  up: 'CREATE TABLE notes (id TEXT PRIMARY KEY NOT NULL) STRICT;',
}

describe('roundTripDepartures', () => {
  it('finds none where every migration undoes itself', async () => {
    let label = {
      down: 'ALTER TABLE notes DROP COLUMN label;',
      up: 'ALTER TABLE notes ADD COLUMN label TEXT;',
    }
    assert.deepEqual(
      await withMigrations(
        { '20260101120000_notes': NOTES, '20260102120000_label': label },
        roundTripDepartures,
      ),
      [],
    )
  })

  it('names a migration without down.sql and goes on', async () => {
    assert.deepEqual(
      await withMigrations(
        {
          '20260101120000_notes': { up: NOTES.up },
          '20260102120000_index': {
            down: '-- Nothing.',
            up: 'CREATE INDEX notes_id ON notes (id);',
          },
        },
        roundTripDepartures,
      ),
      [
        '20260101120000_notes: no down.sql',
        '20260102120000_index: down.sql leaves index notes_id different',
      ],
    )
  })

  it('names a migration whose down.sql fails, with SQLite’s reason', async () => {
    assert.deepEqual(
      await withMigrations(
        { '20260101120000_notes': { ...NOTES, down: 'DROP TABLE marks;' } },
        roundTripDepartures,
      ),
      ['20260101120000_notes: down.sql fails: no such table: marks'],
    )
  })
})
