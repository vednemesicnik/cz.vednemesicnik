import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { sql } from 'remix/data-table'
import { after, beforeEach, describe, it } from 'remix/test'

import { stamp } from '../domain/time.ts'
import { createAdministratorStore } from './administrators.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createPeopleStore, type PeopleStore } from './people.server.ts'

const AT = Temporal.Instant.from('2026-12-17T10:00:00Z')
const LATER = AT.add({ hours: 2 })
const MARIE = 'marie.horakova@vednemesicnik.test'
const JANA = 'jana.novakova@vednemesicnik.test'
const TOMAS = 'tomas.dvorak@vednemesicnik.test'
const EVA = 'eva.mala@vednemesicnik.test'
const PETR = 'petr.svoboda@vednemesicnik.test'
const KLARA = 'klara.vesela@vednemesicnik.test'
const ONDREJ = 'ondrej.kral@vednemesicnik.test'
/** The guide whose event names Ondřej. */
const GUIDE = newRowId()

let opened: OpenDatabase | undefined
let people: PeopleStore

async function emails(): Promise<string[]> {
  let result = await opened!.database.exec(sql`SELECT email FROM people ORDER BY email`)
  return (result.rows ?? []).map((row) => String(row['email']))
}

describe('the people store', () => {
  beforeEach(async () => {
    await opened?.close()
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    people = createPeopleStore(opened.database)
  })

  after(async () => {
    await opened?.close()
  })

  it('keeps the name Google gave at the latest sign-in', async () => {
    await people.recordSignIn(JANA, 'Jana', AT)
    await people.recordSignIn(JANA, 'Jana Nováková', LATER)
    assert.equal(await people.displayName(JANA), 'Jana Nováková')
    assert.equal(await people.displayName(EVA), null)
  })

  it('sweeps only the people nothing names and nobody saw lately', async () => {
    for (let email of [MARIE, JANA, PETR, TOMAS, KLARA, ONDREJ])
      await people.recordSignIn(email, email, AT)
    await people.recordSignIn(EVA, EVA, LATER)
    await createAdministratorStore(opened!.database).seedFirst(MARIE, AT)
    await opened!.database.exec(
      sql`INSERT INTO sessions (id, email, data, created_at, expires_at, last_seen_at)
        VALUES ('s1', ${JANA}, '{}', ${stamp(AT)}, ${stamp(AT.add({ hours: 168 }))}, ${stamp(AT)})`,
    )
    await opened!.database.exec(
      sql`INSERT INTO links (id, label, url, position, updated_by, updated_at)
        VALUES (${newRowId()}, 'Publikace', 'https://publikace.vednemesicnik.test/', 0, ${PETR}, ${stamp(AT)})`,
    )

    await opened!.database.exec(
      sql`INSERT INTO guides (id, key, title, body, created_at, updated_by, updated_at)
        VALUES (${GUIDE}, 'tahak', 'Tahák', 'Text', ${stamp(AT)}, ${KLARA}, ${stamp(AT)})`,
    )
    await opened!.database.exec(
      sql`INSERT INTO guide_events (id, guide_id, kind, actor_email, at)
        VALUES (${newRowId()}, ${GUIDE}, 'edited', ${ONDREJ}, ${stamp(AT)})`,
    )

    assert.equal(await people.sweep(AT.add({ hours: 1 })), 1)
    assert.deepEqual(await emails(), [EVA, JANA, KLARA, MARIE, ONDREJ, PETR])
  })
})
