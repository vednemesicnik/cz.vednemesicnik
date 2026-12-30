import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { after, beforeEach, describe, it } from 'remix/test'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'

import { stamp } from '../domain/time.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import type { Keeper } from './keeper.server.ts'
import { createLinkStore, type LinkDraft, type LinkStore } from './links.server.ts'
import * as schema from './schema.generated.ts'
import { createSectionStore, type SectionStore } from './sections.server.ts'

const AT = Temporal.Instant.from('2026-12-18T10:00:00Z')
const MARIE = 'marie.horakova@vednemesicnik.test'
const SPOLEK_GROUP = 'vsichni@vednemesicnik.test'
const REDAKCE_GROUP = 'sefredaktorstvo@vednemesicnik.test'

/** In both groups: keeps every section and Pro všechny. */
const BOTH: Keeper = { groups: [SPOLEK_GROUP, REDAKCE_GROUP], id: newRowId() }
/** A member of the association outside Redakce. */
const SPOLEK_ONLY: Keeper = { groups: [SPOLEK_GROUP], id: newRowId() }
/** An editor-in-chief outside the association: reads Redakce, keeps nothing. */
const REDAKCE_ONLY: Keeper = { groups: [REDAKCE_GROUP], id: newRowId() }

const PEOPLE = [
  { email: MARIE, id: BOTH.id },
  { email: 'jana.novakova@vednemesicnik.test', id: SPOLEK_ONLY.id },
  { email: 'tomas.dvorak@vednemesicnik.test', id: REDAKCE_ONLY.id },
]

let opened: OpenDatabase | undefined
let links: LinkStore
let sections: SectionStore
let spolekId: string
let redakceId: string

function draft(label: string, sectionId: string | null): LinkDraft {
  return {
    description: null,
    label,
    sectionId,
    url: `https://${label.toLowerCase().replaceAll(' ', '-')}.external.test`,
  }
}

async function labels(sectionId: string | null): Promise<string[]> {
  return (await links.list())
    .filter((link) => link.sectionId === sectionId)
    .map(({ label }) => label)
}

async function idOf(label: string): Promise<string> {
  let link = (await links.list()).find((candidate) => candidate.label === label)
  assert.ok(link)
  return link.id
}

describe('the link store', () => {
  beforeEach(async () => {
    await opened?.close()
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    await createAdministratorStore(opened.database).seedFirst(MARIE, AT)
    for (let person of PEOPLE) {
      await opened.database.create(schema.people, {
        ...person,
        display_name: null,
        first_seen_at: stamp(AT),
      })
    }
    sections = createSectionStore(opened.database)
    links = createLinkStore(opened.database)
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

  it('adds a link at the end of its section', async () => {
    await links.add(BOTH, draft('Publikace', redakceId), AT)
    await links.add(BOTH, draft('Zadosti', redakceId), AT)
    await links.add(BOTH, draft('Slack', null), AT)

    assert.deepEqual(await labels(redakceId), ['Publikace', 'Zadosti'])
    assert.deepEqual(await labels(null), ['Slack'])
  })

  it('says on the link who changed it last', async () => {
    let changedBy = async () => {
      let [link] = await opened!.database.findMany(schema.links)
      return link?.updated_by
    }
    await links.add(BOTH, draft('Slack', null), AT)
    assert.equal(await changedBy(), BOTH.id)

    let id = await idOf('Slack')
    await links.update(SPOLEK_ONLY, id, 1, draft('Slack', null), AT)
    assert.equal(await changedBy(), SPOLEK_ONLY.id)
    await links.remove(BOTH, id, 2, AT)
    assert.equal(await changedBy(), BOTH.id)
    await links.restore(SPOLEK_ONLY, id, AT)
    assert.equal(await changedBy(), SPOLEK_ONLY.id)
  })

  it('counts a removed link towards the end, so one restored shares no position', async () => {
    for (let label of ['A', 'B']) await links.add(BOTH, draft(label, spolekId), AT)
    let removed = await idOf('B')
    await links.remove(BOTH, removed, 1, AT)
    await links.add(BOTH, draft('C', spolekId), AT)
    await links.restore(BOTH, removed, AT)

    let rows = await opened!.database.findMany(schema.links, { orderBy: ['label', 'asc'] })
    assert.deepEqual(
      rows.map(({ label, position }) => [label, position]),
      [
        ['A', 1],
        ['B', 2],
        ['C', 3],
      ],
    )
  })

  it('lets a member of the association keep only the sections of their groups', async () => {
    assert.deepEqual(await links.add(SPOLEK_ONLY, draft('Ukoly', spolekId), AT), { ok: true })
    assert.deepEqual(await links.add(SPOLEK_ONLY, draft('Slack', null), AT), { ok: true })
    assert.deepEqual(await links.add(SPOLEK_ONLY, draft('Publikace', redakceId), AT), {
      ok: false,
      reason: 'not-keeper',
    })
  })

  it('lets nobody outside the association keep anything, Pro všechny included', async () => {
    assert.deepEqual(await links.add(REDAKCE_ONLY, draft('Publikace', redakceId), AT), {
      ok: false,
      reason: 'not-keeper',
    })
    assert.deepEqual(await links.add(REDAKCE_ONLY, draft('Slack', null), AT), {
      ok: false,
      reason: 'not-keeper',
    })
  })

  it('refuses any address but https', async () => {
    for (let url of ['javascript:alert(1)', 'http://external.test', 'data:text/html,x', 'https:']) {
      assert.deepEqual(await links.add(BOTH, { ...draft('X', null), url }, AT), {
        ok: false,
        reason: 'invalid-url',
      })
    }
    assert.deepEqual(await labels(null), [])
  })

  it('refuses a move into a section the person cannot keep', async () => {
    await links.add(BOTH, draft('Ukoly', spolekId), AT)
    let link = await links.find(await idOf('Ukoly'))
    assert.ok(link)

    let result = await links.update(
      SPOLEK_ONLY,
      link.id,
      link.version,
      draft('Ukoly', redakceId),
      AT,
    )

    assert.deepEqual(result, { ok: false, reason: 'not-keeper' })
    assert.deepEqual(await labels(spolekId), ['Ukoly'])
  })

  it('saves an edit made on the version it was drawn with, and refuses an older one', async () => {
    await links.add(BOTH, draft('Publikace', redakceId), AT)
    let id = await idOf('Publikace')
    let drawn = (await links.find(id))!.version

    assert.deepEqual(await links.update(BOTH, id, drawn, draft('Publikace 2', redakceId), AT), {
      ok: true,
    })
    assert.deepEqual(await links.update(BOTH, id, drawn, draft('Publikace 3', redakceId), AT), {
      ok: false,
      reason: 'changed',
    })
    assert.deepEqual(await labels(redakceId), ['Publikace 2'])
  })

  it('puts a link moved to another section at the end there', async () => {
    await links.add(BOTH, draft('Slack', null), AT)
    await links.add(BOTH, draft('Publikace', redakceId), AT)
    let slack = (await links.find(await idOf('Slack')))!

    await links.update(BOTH, slack.id, slack.version, draft('Slack', redakceId), AT)

    assert.deepEqual(await labels(redakceId), ['Publikace', 'Slack'])
    assert.deepEqual(await labels(null), [])
  })

  it('moves a link up or down within its section, from the order seen', async () => {
    for (let label of ['A', 'B', 'C']) await links.add(BOTH, draft(label, spolekId), AT)
    let seen = await Promise.all(['A', 'B', 'C'].map(idOf))

    assert.deepEqual(await links.move(BOTH, seen[2]!, seen, 'up'), { ok: true })
    assert.deepEqual(await labels(spolekId), ['A', 'C', 'B'])

    assert.deepEqual(await links.move(BOTH, seen[0]!, seen, 'down'), {
      ok: false,
      reason: 'changed',
    })
    assert.deepEqual(await labels(spolekId), ['A', 'C', 'B'])
  })

  it('moves a link to the place it was dragged to, from the order seen', async () => {
    for (let label of ['A', 'B', 'C']) await links.add(BOTH, draft(label, spolekId), AT)
    let seen = await Promise.all(['A', 'B', 'C'].map(idOf))

    assert.deepEqual(await links.move(BOTH, seen[2]!, seen, 0), { ok: true })
    assert.deepEqual(await labels(spolekId), ['C', 'A', 'B'])
    assert.equal((await links.move(BOTH, seen[0]!, seen, 2)).ok, false)
    assert.deepEqual(await labels(spolekId), ['C', 'A', 'B'])
  })

  it('leaves the order as it is at its ends', async () => {
    for (let label of ['A', 'B']) await links.add(BOTH, draft(label, null), AT)
    let seen = await Promise.all(['A', 'B'].map(idOf))

    assert.deepEqual(await links.move(BOTH, seen[0]!, seen, 'up'), { ok: true })
    assert.deepEqual(await labels(null), ['A', 'B'])
  })

  it('removes a link to be restored until the sweep', async () => {
    await links.add(BOTH, draft('Publikace', redakceId), AT)
    let link = (await links.find(await idOf('Publikace')))!

    assert.deepEqual(await links.remove(BOTH, link.id, link.version, AT), { ok: true })
    assert.deepEqual(await labels(redakceId), [])
    assert.equal((await links.find(link.id))?.isRemoved, true)

    assert.deepEqual(await links.restore(BOTH, link.id, AT), { ok: true })
    assert.deepEqual(await labels(redakceId), ['Publikace'])
  })

  it('puts the older of two links first when one is restored to a position taken', async () => {
    for (let label of ['A', 'B', 'C']) await links.add(BOTH, draft(label, spolekId), AT)
    let [first, second, third] = await Promise.all(['A', 'B', 'C'].map(idOf))
    await links.remove(BOTH, second!, 1, AT)
    await links.move(BOTH, third!, [first!, third!], 'up')

    assert.deepEqual(await links.restore(BOTH, second!, AT), { ok: true })

    assert.deepEqual(await labels(spolekId), ['C', 'A', 'B'])
    assert.deepEqual(await links.move(BOTH, second!, [third!, first!, second!], 'up'), { ok: true })
    assert.deepEqual(await labels(spolekId), ['C', 'B', 'A'])
  })

  it('refuses removing a link changed since the page was drawn', async () => {
    await links.add(BOTH, draft('Publikace', redakceId), AT)
    let link = (await links.find(await idOf('Publikace')))!
    await links.update(BOTH, link.id, link.version, draft('Publikace 2', redakceId), AT)

    assert.deepEqual(await links.remove(BOTH, link.id, link.version, AT), {
      ok: false,
      reason: 'changed',
    })
  })

  it('sweeps the links removed before the given instant', async () => {
    await links.add(BOTH, draft('Old', null), AT)
    await links.add(BOTH, draft('New', null), AT)
    let old = (await links.find(await idOf('Old')))!
    let fresh = (await links.find(await idOf('New')))!
    await links.remove(BOTH, old.id, old.version, AT)
    await links.remove(BOTH, fresh.id, fresh.version, AT.add({ hours: 20 }))

    assert.equal(await links.sweep(AT.add({ hours: 10 })), 1)
    assert.equal(await links.find(old.id), null)
    assert.ok(await links.find(fresh.id))
  })

  it('keeps a section with a link from removal, and lets one with only removed links go', async () => {
    await links.add(BOTH, draft('Publikace', redakceId), AT)
    assert.deepEqual(await sections.remove(MARIE, redakceId, AT), {
      ok: false,
      reason: 'not-empty',
    })

    let link = (await links.find(await idOf('Publikace')))!
    await links.remove(BOTH, link.id, link.version, AT)

    assert.deepEqual(await sections.remove(MARIE, redakceId, AT), { ok: true })
    assert.equal(await links.find(link.id), null)
  })
})
