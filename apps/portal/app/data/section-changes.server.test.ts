import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  createSettingsChangeStore,
  type FieldChange,
} from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { createPeopleStore, sweepPeople } from '@vednemesicnik/server-kit/sign-in/people.server.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { sectionOrderValue } from '../domain/section-order.ts'
import {
  KEEPER_SECTION_FIELD,
  SECTION_ORDER_FIELD,
  sectionGroupField,
  sectionNameField,
} from '../domain/settings-fields.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createSectionStore, type SectionDraft, type SectionStore } from './sections.server.ts'

/* What each change of a section leaves in the changes of Settings. */

const ADDED = Temporal.Instant.from('2026-12-17T10:00:00Z')
const LATER = Temporal.Instant.from('2026-12-18T10:00:00Z')
const MARIE = 'marie.horakova@vednemesicnik.test'
const JANA = 'jana.novakova@vednemesicnik.test'

const SPOLEK: SectionDraft = {
  groupEmail: 'vsichni@vednemesicnik.test',
  keepsContent: true,
  name: 'Spolek',
}
const REDAKCE: SectionDraft = {
  groupEmail: 'redakce@vednemesicnik.test',
  keepsContent: false,
  name: 'Redakce',
}
const VYBOR: SectionDraft = {
  groupEmail: 'vybor@vednemesicnik.test',
  keepsContent: false,
  name: 'Výbor',
}

describe('the changes of a section', () => {
  let opened: OpenDatabase
  let sections: SectionStore
  let ids: Record<string, string>

  beforeEach(async () => {
    opened = openDatabase(':memory:')
    let { database } = opened
    await migrateDatabase(database)
    await createAdministratorStore(database).seedFirst(MARIE, ADDED)
    let people = createPeopleStore(database)
    await people.recordSignIn(MARIE, 'Marie Horáková', ADDED)
    await people.recordSignIn(JANA, 'Jana Nováková', ADDED)
    sections = createSectionStore(database)
    for (let draft of [SPOLEK, REDAKCE, VYBOR]) {
      assert.deepEqual(await sections.add(MARIE, draft, ADDED), { ok: true })
    }
    ids = Object.fromEntries((await sections.list()).map(({ id, name }) => [name, id]))
  })

  afterEach(() => opened.close())

  /** What was recorded after the sections were added, newest first, without who and when. */
  async function recorded(): Promise<FieldChange[]> {
    let changes = await createSettingsChangeStore(opened.database).all()
    return changes
      .filter(({ at }) => !at.equals(ADDED))
      .map(({ field, newValue, oldValue }) => ({ field, newValue, oldValue }))
  }

  it('hold the name, the group and the mark it was added with, who added it and when', async () => {
    let changes = await createSettingsChangeStore(opened.database).all()
    let added = { at: ADDED, by: { email: null, name: 'Marie Horáková' }, oldValue: null }
    assert.deepEqual(
      changes.map(({ id: _id, ...change }) => change),
      [
        { ...added, field: sectionNameField(ids.Výbor!), newValue: 'Výbor' },
        { ...added, field: sectionGroupField(ids.Výbor!), newValue: VYBOR.groupEmail },
        { ...added, field: sectionNameField(ids.Redakce!), newValue: 'Redakce' },
        { ...added, field: sectionGroupField(ids.Redakce!), newValue: REDAKCE.groupEmail },
        { ...added, field: sectionNameField(ids.Spolek!), newValue: 'Spolek' },
        { ...added, field: sectionGroupField(ids.Spolek!), newValue: SPOLEK.groupEmail },
        { ...added, field: KEEPER_SECTION_FIELD, newValue: 'Spolek' },
      ],
    )
  })

  it('hold only what an edit changed', async () => {
    let groupEmail = 'sefredaktorstvo@vednemesicnik.test'
    await sections.update(MARIE, ids.Redakce!, { ...REDAKCE, groupEmail }, LATER)
    assert.deepEqual(await recorded(), [
      {
        field: sectionGroupField(ids.Redakce!),
        newValue: groupEmail,
        oldValue: REDAKCE.groupEmail,
      },
    ])
  })

  it('hold the mark once it moves, by the names both sections have after the save', async () => {
    await sections.update(
      MARIE,
      ids.Redakce!,
      { ...REDAKCE, keepsContent: true, name: 'Noviny' },
      LATER,
    )
    assert.deepEqual(await recorded(), [
      { field: sectionNameField(ids.Redakce!), newValue: 'Noviny', oldValue: 'Redakce' },
      { field: KEEPER_SECTION_FIELD, newValue: 'Noviny', oldValue: 'Spolek' },
    ])
  })

  it('hold the mark that a new section takes', async () => {
    await sections.add(
      MARIE,
      { groupEmail: 'web@vednemesicnik.test', keepsContent: true, name: 'Web' },
      LATER,
    )
    assert.deepEqual((await recorded()).at(-1), {
      field: KEEPER_SECTION_FIELD,
      newValue: 'Web',
      oldValue: 'Spolek',
    })
  })

  it('hold the new name alone when the marked section is renamed', async () => {
    let name = { field: sectionNameField(ids.Spolek!), newValue: 'Klub', oldValue: 'Spolek' }
    await sections.update(MARIE, ids.Spolek!, { ...SPOLEK, name: 'Klub' }, LATER)
    assert.deepEqual(await recorded(), [name])
  })

  it('hold the order before and after a move', async () => {
    let seen = [ids.Spolek!, ids.Redakce!, ids.Výbor!]
    await sections.move(MARIE, ids.Výbor!, seen, 0, LATER)
    assert.deepEqual(await recorded(), [
      {
        field: SECTION_ORDER_FIELD,
        newValue: sectionOrderValue(['Výbor', 'Spolek', 'Redakce']),
        oldValue: sectionOrderValue(['Spolek', 'Redakce', 'Výbor']),
      },
    ])
  })

  it('hold its removal by its name', async () => {
    await sections.remove(MARIE, ids.Výbor!, LATER)
    assert.deepEqual(await recorded(), [
      { field: sectionNameField(ids.Výbor!), newValue: null, oldValue: 'Výbor' },
    ])
  })

  it('hold nothing of a save that changes nothing, nor of a refused one', async () => {
    let seen = [ids.Spolek!, ids.Redakce!, ids.Výbor!]
    await sections.update(MARIE, ids.Redakce!, REDAKCE, LATER)
    await sections.update(MARIE, ids.Spolek!, SPOLEK, LATER)
    await sections.move(MARIE, ids.Spolek!, seen, 'up', LATER)
    let refusals = [
      await sections.add(MARIE, SPOLEK, LATER),
      await sections.update(MARIE, ids.Redakce!, { ...REDAKCE, name: 'Spolek' }, LATER),
      await sections.update(JANA, ids.Redakce!, { ...REDAKCE, name: 'Web' }, LATER),
      await sections.move(MARIE, ids.Výbor!, seen.toReversed(), 'up', LATER),
      await sections.move(JANA, ids.Výbor!, seen, 'up', LATER),
      await sections.remove(MARIE, ids.Spolek!, LATER),
      await sections.remove(JANA, ids.Výbor!, LATER),
    ]
    assert.deepEqual(
      refusals.map(({ ok }) => ok),
      refusals.map(() => false),
    )
    assert.deepEqual(await recorded(), [])
  })

  it('hold the change back when they cannot be written', async () => {
    await opened.database.exec('DROP TABLE settings_changes')
    let before = await sections.list()
    let web = { ...REDAKCE, keepsContent: true, name: 'Web' }

    await assert.rejects(
      sections.add(MARIE, { ...web, groupEmail: 'web@vednemesicnik.test' }, LATER),
    )
    await assert.rejects(sections.update(MARIE, ids.Redakce!, web, LATER))
    await assert.rejects(
      sections.move(MARIE, ids.Výbor!, [ids.Spolek!, ids.Redakce!, ids.Výbor!], 'up', LATER),
    )
    await assert.rejects(sections.remove(MARIE, ids.Výbor!, LATER))

    assert.deepEqual(await sections.list(), before)
  })

  it('keep whoever made them for good, also once they no longer administer', async () => {
    let { database } = opened
    let administrators = createAdministratorStore(database)
    await administrators.add(MARIE, JANA, ADDED)
    await sections.remove(JANA, ids.Výbor!, LATER)
    let jana = (await administrators.list()).find(({ email }) => email === JANA)
    assert.deepEqual(await administrators.remove(MARIE, jana!.id), { ok: true })

    assert.equal(await sweepPeople(database, LATER.add({ hours: 24 * 3650 })), 0)
    let change = await createSettingsChangeStore(database).latest()
    assert.equal(change?.by.name, 'Jana Nováková')
  })
})
