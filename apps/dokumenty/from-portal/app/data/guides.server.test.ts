import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { after, beforeEach, describe, it } from 'remix/test'

import { createAdministratorStore } from './administrators.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createGuideStore, type GuideDraft, type GuideStore } from './guides.server.ts'
import type { Keeper } from './keeper.server.ts'
import { createPeopleStore } from './people.server.ts'
import { createSectionStore, type SectionStore } from './sections.server.ts'

const AT = Temporal.Instant.from('2026-12-18T10:00:00Z')
const LATER = Temporal.Instant.from('2026-12-18T11:00:00Z')
const MARIE = 'marie.horakova@vednemesicnik.test'
const SPOLEK_GROUP = 'vsichni@vednemesicnik.test'
const REDAKCE_GROUP = 'sefredaktorstvo@vednemesicnik.test'

/** In both groups: keeps every section's guides and the shared ones. */
const BOTH: Keeper = { email: MARIE, groups: [SPOLEK_GROUP, REDAKCE_GROUP] }
/** A member of the association outside Redakce. */
const SPOLEK_ONLY: Keeper = { email: 'jana.novakova@vednemesicnik.test', groups: [SPOLEK_GROUP] }
/** An editor-in-chief outside the association: reads Redakce's guides, keeps none. */
const REDAKCE_ONLY: Keeper = { email: 'tomas.dvorak@vednemesicnik.test', groups: [REDAKCE_GROUP] }

let opened: OpenDatabase | undefined
let guides: GuideStore
let sections: SectionStore
let spolekId: string
let redakceId: string

function draft(title: string, sectionId: string | null, body = 'Text návodu.'): GuideDraft {
  return { body, sectionId, title }
}

async function kinds(key: string): Promise<string[]> {
  let guide = await guides.find(key)
  assert.ok(guide)
  return (await guides.history(guide.id)).map(({ kind }) => kind)
}

describe('the guide store', () => {
  beforeEach(async () => {
    await opened?.close()
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    await createAdministratorStore(opened.database).seedFirst(MARIE, AT)
    sections = createSectionStore(opened.database)
    guides = createGuideStore(opened.database)
    await sections.add(MARIE, { groupEmail: SPOLEK_GROUP, keepsContent: true, name: 'Spolek' }, AT)
    await sections.add(
      MARIE,
      { groupEmail: REDAKCE_GROUP, keepsContent: false, name: 'Redakce' },
      AT,
    )
    let [spolek, redakce] = await sections.list()
    spolekId = spolek!.id
    redakceId = redakce!.id
  })

  after(async () => {
    await opened?.close()
  })

  it('creates a guide under its key with who wrote it and its first event', async () => {
    await createPeopleStore(opened!.database).recordSignIn(MARIE, 'Marie Horáková', AT)
    assert.deepEqual(await guides.create(BOTH, 'pozvanka', draft('Pozvánka', redakceId), AT), {
      ok: true,
    })

    let guide = await guides.find('pozvanka')
    assert.equal(guide?.title, 'Pozvánka')
    assert.equal(guide?.sectionId, redakceId)
    assert.equal(guide?.version, 1)
    assert.deepEqual(guide?.updatedBy, { email: MARIE, name: 'Marie Horáková' })
    assert.deepEqual(await kinds('pozvanka'), ['created'])
  })

  it('refuses a key another guide has', async () => {
    await guides.create(BOTH, 'tahak', draft('Tahák', null), AT)
    assert.deepEqual(await guides.create(BOTH, 'tahak', draft('Jiný', null), AT), {
      ok: false,
      reason: 'key-taken',
    })
  })

  it('lets a member keep only the sections they are in, and the shared guides', async () => {
    assert.deepEqual(await guides.create(SPOLEK_ONLY, 'a', draft('A', redakceId), AT), {
      ok: false,
      reason: 'not-keeper',
    })
    assert.deepEqual(await guides.create(REDAKCE_ONLY, 'b', draft('B', redakceId), AT), {
      ok: false,
      reason: 'not-keeper',
    })
    assert.deepEqual(await guides.create(REDAKCE_ONLY, 'c', draft('C', null), AT), {
      ok: false,
      reason: 'not-keeper',
    })
    assert.deepEqual(await guides.create(SPOLEK_ONLY, 'd', draft('D', null), AT), { ok: true })
    assert.deepEqual(await guides.create(SPOLEK_ONLY, 'e', draft('E', spolekId), AT), { ok: true })
  })

  it('saves on the version it was drawn with and refuses one somebody saved first', async () => {
    await guides.create(BOTH, 'tahak', draft('Tahák', null), AT)
    let guide = await guides.find('tahak')
    assert.ok(guide)

    let edited = draft('Tahák', null, 'Nový text.')
    assert.deepEqual(await guides.update(BOTH, guide.id, 1, edited, LATER), { ok: true })
    assert.deepEqual(await guides.update(SPOLEK_ONLY, guide.id, 1, draft('Můj', null), LATER), {
      ok: false,
      reason: 'changed',
    })

    let saved = await guides.find('tahak')
    assert.equal(saved?.body, 'Nový text.')
    assert.equal(saved?.version, 2)
    assert.equal(saved?.updatedAt.toString(), LATER.toString())
  })

  it('writes the events of what a save changed, and nothing for a save that changed nothing', async () => {
    await guides.create(BOTH, 'tahak', draft('Tahák', spolekId), AT)
    let id = (await guides.find('tahak'))!.id

    await guides.update(BOTH, id, 1, draft('Tahák', spolekId), LATER)
    assert.equal((await guides.find('tahak'))?.version, 1)

    await guides.update(BOTH, id, 1, draft('Tahák', null, 'Jinak.'), LATER)
    await guides.update(BOTH, id, 2, draft('Tahák', redakceId, 'Jinak.'), LATER)
    await guides.update(BOTH, id, 3, draft('Tahák', spolekId, 'Jinak.'), LATER)
    assert.deepEqual(await kinds('tahak'), ['moved', 'unshared', 'shared', 'edited', 'created'])
  })

  it('moves a guide only for somebody who may keep it at both ends', async () => {
    await guides.create(BOTH, 'tahak', draft('Tahák', spolekId), AT)
    let id = (await guides.find('tahak'))!.id
    assert.deepEqual(await guides.update(SPOLEK_ONLY, id, 1, draft('Tahák', redakceId), LATER), {
      ok: false,
      reason: 'not-keeper',
    })
    assert.deepEqual(await guides.update(SPOLEK_ONLY, id, 1, draft('Tahák', null), LATER), {
      ok: true,
    })
  })

  it('deletes a guide together with its history', async () => {
    await guides.create(BOTH, 'tahak', draft('Tahák', null), AT)
    let id = (await guides.find('tahak'))!.id
    assert.deepEqual(await guides.remove(REDAKCE_ONLY, id), { ok: false, reason: 'not-keeper' })
    assert.deepEqual(await guides.remove(SPOLEK_ONLY, id), { ok: true })

    assert.equal(await guides.find('tahak'), null)
    let events = await opened!.database.exec(sql`SELECT COUNT(*) AS n FROM guide_events`)
    assert.equal(Number(events.rows?.[0]?.['n']), 0)
    assert.deepEqual(await guides.create(BOTH, 'tahak', draft('Znovu', null), LATER), { ok: true })
  })

  it('keeps a section that holds a guide from being removed', async () => {
    await guides.create(BOTH, 'pozvanka', draft('Pozvánka', redakceId), AT)
    assert.deepEqual(await sections.remove(MARIE, redakceId), { ok: false, reason: 'not-empty' })
  })

  it('sweeps the events older than the moment it is given', async () => {
    await guides.create(BOTH, 'tahak', draft('Tahák', null), AT)
    await guides.update(BOTH, (await guides.find('tahak'))!.id, 1, draft('T', null), LATER)
    assert.equal(await guides.sweepEvents(LATER), 1)
    assert.deepEqual(await kinds('tahak'), ['edited'])
  })
})
