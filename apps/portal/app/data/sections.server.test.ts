import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, beforeEach, describe, it } from 'remix/test'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { createPeopleStore } from '@vednemesicnik/server-kit/sign-in/people.server.ts'

import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createSectionStore, type SectionDraft, type SectionStore } from './sections.server.ts'

const AT = Temporal.Instant.from('2026-12-17T10:00:00Z')
const MARIE = 'marie.horakova@vednemesicnik.test'
const JANA = 'jana.novakova@vednemesicnik.test'

const REDAKCE: SectionDraft = {
  groupEmail: 'sefredaktorstvo@vednemesicnik.test',
  keepsContent: false,
  name: 'Redakce',
}
const SPOLEK: SectionDraft = {
  groupEmail: 'vsichni@vednemesicnik.test',
  keepsContent: true,
  name: 'Spolek',
}
const VYBOR: SectionDraft = {
  groupEmail: 'vybor@vednemesicnik.test',
  keepsContent: false,
  name: 'Výbor',
}

let opened: OpenDatabase | undefined
let sections: SectionStore

async function marked(): Promise<string[]> {
  return (await sections.list()).filter((section) => section.keepsContent).map(({ name }) => name)
}

describe('the section store', () => {
  beforeEach(async () => {
    await opened?.close()
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    await createAdministratorStore(opened.database).seedFirst(MARIE, AT)
    await createPeopleStore(opened.database).recordSignIn(MARIE, 'Marie Horáková', AT)
    sections = createSectionStore(opened.database)
  })

  after(async () => {
    await opened?.close()
  })

  it('appends a section to the order', async () => {
    await sections.add(MARIE, SPOLEK, AT)
    await sections.add(MARIE, REDAKCE, AT)

    assert.deepEqual(
      (await sections.list()).map(({ name }) => name),
      ['Spolek', 'Redakce'],
    )
  })

  it('moves the mark to a section saved with it, and never takes it away otherwise', async () => {
    await sections.add(MARIE, SPOLEK, AT)
    await sections.add(MARIE, REDAKCE, AT)
    let [spolek, redakce] = await sections.list()

    await sections.update(MARIE, spolek!.id, { ...SPOLEK, keepsContent: false }, AT)
    assert.deepEqual(await marked(), ['Spolek'])

    await sections.update(MARIE, redakce!.id, { ...REDAKCE, keepsContent: true }, AT)
    assert.deepEqual(await marked(), ['Redakce'])
  })

  it('refuses a name or a group another section has', async () => {
    await sections.add(MARIE, SPOLEK, AT)

    assert.deepEqual(await sections.add(MARIE, { ...REDAKCE, name: 'Spolek' }, AT), {
      ok: false,
      reason: 'duplicate-name',
    })
    assert.deepEqual(await sections.add(MARIE, { ...REDAKCE, groupEmail: SPOLEK.groupEmail }, AT), {
      ok: false,
      reason: 'duplicate-group',
    })
  })

  it('refuses to remove the marked section, and removes another', async () => {
    await sections.add(MARIE, SPOLEK, AT)
    await sections.add(MARIE, REDAKCE, AT)
    let [spolek, redakce] = await sections.list()

    assert.deepEqual(await sections.remove(MARIE, spolek!.id, AT), {
      ok: false,
      reason: 'keeps-content',
    })
    assert.deepEqual(await sections.remove(MARIE, redakce!.id, AT), { ok: true })
    assert.equal((await sections.list()).length, 1)
  })

  it('moves a section up or down from the order seen, and refuses an order that changed', async () => {
    await sections.add(MARIE, SPOLEK, AT)
    await sections.add(MARIE, REDAKCE, AT)
    await sections.add(MARIE, VYBOR, AT)
    let seen = (await sections.list()).map(({ id }) => id)
    let names = async () => (await sections.list()).map(({ name }) => name)

    assert.deepEqual(await sections.move(MARIE, seen[2]!, seen, 'up', AT), { ok: true })
    assert.deepEqual(await names(), ['Spolek', 'Výbor', 'Redakce'])

    assert.deepEqual(await sections.move(MARIE, seen[0]!, seen, 'down', AT), {
      ok: false,
      reason: 'changed',
    })
    assert.deepEqual(await names(), ['Spolek', 'Výbor', 'Redakce'])

    let now = (await sections.list()).map(({ id }) => id)
    assert.deepEqual(await sections.move(MARIE, now[0]!, now, 'up', AT), { ok: true })
    assert.deepEqual(await names(), ['Spolek', 'Výbor', 'Redakce'])
  })

  it('puts a new section at the end of an order that was changed', async () => {
    await sections.add(MARIE, SPOLEK, AT)
    await sections.add(MARIE, REDAKCE, AT)
    let seen = (await sections.list()).map(({ id }) => id)
    await sections.move(MARIE, seen[1]!, seen, 'up', AT)
    await sections.add(MARIE, VYBOR, AT)

    assert.deepEqual(
      (await sections.list()).map(({ name }) => name),
      ['Redakce', 'Spolek', 'Výbor'],
    )
  })

  it('refuses every change of somebody who does not administer', async () => {
    assert.deepEqual(await sections.add(JANA, SPOLEK, AT), { ok: false, reason: 'not-admin' })
    await sections.add(MARIE, SPOLEK, AT)
    await sections.add(MARIE, REDAKCE, AT)
    let seen = (await sections.list()).map(({ id }) => id)
    assert.deepEqual(await sections.move(JANA, seen[1]!, seen, 'up', AT), {
      ok: false,
      reason: 'not-admin',
    })
  })
})
