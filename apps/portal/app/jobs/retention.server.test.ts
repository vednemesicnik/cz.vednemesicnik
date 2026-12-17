import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, describe, it } from 'remix/test'

import { createAdministratorStore } from '../data/administrators.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from '../data/database.server.ts'
import { createGuideStore } from '../data/guides.server.ts'
import { createLinkStore } from '../data/links.server.ts'
import { createSectionStore } from '../data/sections.server.ts'
import { sweepOldGuideEvents, sweepRemovedLinks } from './retention.server.ts'

const MARIE = 'marie.horakova@vednemesicnik.test'
const SPOLEK_GROUP = 'vsichni@vednemesicnik.test'
/** A member of the association, who keeps the links for everybody. */
const KEEPER = { email: MARIE, groups: [SPOLEK_GROUP] }
/* 11:00 in Prague on 18 Dec, whose day began at 23:00 UTC on 17 Dec. */
const AT = Temporal.Instant.from('2026-12-18T10:00:00Z')

let opened: OpenDatabase | undefined

describe('the retention', () => {
  after(async () => {
    await opened?.close()
  })

  it('deletes the links removed before the day began in Prague, not those removed since', async () => {
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    await createAdministratorStore(opened.database).seedFirst(MARIE, AT)
    let spolek = { groupEmail: SPOLEK_GROUP, keepsContent: true, name: 'Spolek' }
    await createSectionStore(opened.database).add(MARIE, spolek, AT)
    let links = createLinkStore(opened.database)
    for (let label of ['vcera', 'dnes']) {
      let draft = {
        description: null,
        label,
        sectionId: null,
        url: `https://${label}.external.test`,
      }
      await links.add(KEEPER, draft, AT)
    }
    let [yesterday, today] = await links.list()
    /* 23:30 on 17 Dec and 00:30 on 18 Dec in Prague, the same UTC date. */
    await links.remove(KEEPER, yesterday!.id, 1, Temporal.Instant.from('2026-12-17T22:30:00Z'))
    await links.remove(KEEPER, today!.id, 1, Temporal.Instant.from('2026-12-17T23:30:00Z'))

    assert.equal(await sweepRemovedLinks(opened.database, AT), 1)
    assert.equal(await links.find(yesterday!.id), null)
    assert.equal((await links.find(today!.id))?.isRemoved, true)
  })
  it('deletes the guide events older than three years and keeps the guide', async () => {
    await opened?.close()
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    await createAdministratorStore(opened.database).seedFirst(MARIE, AT)
    let spolek = { groupEmail: SPOLEK_GROUP, keepsContent: true, name: 'Spolek' }
    await createSectionStore(opened.database).add(MARIE, spolek, AT)
    let guides = createGuideStore(opened.database)
    let old = Temporal.Instant.from('2023-12-18T09:59:00Z')
    await guides.create(KEEPER, 'tahak', { body: 'Text', sectionId: null, title: 'Tahák' }, old)
    let id = (await guides.find('tahak'))!.id
    await guides.update(KEEPER, id, 1, { body: 'Nový', sectionId: null, title: 'Tahák' }, AT)

    assert.equal(await sweepOldGuideEvents(opened.database, AT), 1)
    assert.deepEqual(
      (await guides.history(id)).map(({ kind }) => kind),
      ['edited'],
    )
    assert.ok(await guides.find('tahak'))
  })
})
