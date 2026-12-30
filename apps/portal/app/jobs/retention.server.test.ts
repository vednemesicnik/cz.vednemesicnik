import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, describe, it } from 'remix/test'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'

import { migrateDatabase, type OpenDatabase, openDatabase } from '../data/database.server.ts'
import type { Keeper } from '../data/keeper.server.ts'
import { createLinkStore } from '../data/links.server.ts'
import { createPeopleStore } from '@vednemesicnik/server-kit/sign-in/people.server.ts'
import { createSectionStore } from '../data/sections.server.ts'
import { createSourceAnswerStore } from '../data/source-answers.server.ts'
import { SOURCE_ANSWER_DAYS, sweepRemovedLinks, sweepSourceAnswers } from './retention.server.ts'

const MARIE = 'marie.horakova@vednemesicnik.test'
const SPOLEK_GROUP = 'vsichni@vednemesicnik.test'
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
    let people = createPeopleStore(opened.database)
    await people.recordSignIn(MARIE, 'Marie Horáková', AT)
    /* A member of the association, who keeps the links for everybody. */
    let keeper: Keeper = { groups: [SPOLEK_GROUP], id: (await people.find(MARIE))!.id }
    let links = createLinkStore(opened.database)
    for (let label of ['vcera', 'dnes']) {
      let draft = {
        description: null,
        label,
        sectionId: null,
        url: `https://${label}.external.test`,
      }
      await links.add(keeper, draft, AT)
    }
    let [yesterday, today] = await links.list()
    /* 23:30 on 17 Dec and 00:30 on 18 Dec in Prague, the same UTC date. */
    await links.remove(keeper, yesterday!.id, 1, Temporal.Instant.from('2026-12-17T22:30:00Z'))
    await links.remove(keeper, today!.id, 1, Temporal.Instant.from('2026-12-17T23:30:00Z'))

    assert.equal(await sweepRemovedLinks(opened.database, AT), 1)
    assert.equal(await links.find(yesterday!.id), null)
    assert.equal((await links.find(today!.id))?.isRemoved, true)
  })

  it('deletes the sources’ answers received more than 30 days ago', async () => {
    let answers = createSourceAnswerStore(opened!.database)
    let old = AT.subtract({ hours: 24 * SOURCE_ANSWER_DAYS, seconds: 1 })
    let recent = AT.subtract({ hours: 24 * SOURCE_ANSWER_DAYS - 1 })
    await answers.keep(MARIE, 'publikace', '{"cards":[]}', old)
    await answers.keep(MARIE, 'zadosti', '{"cards":[]}', recent)

    assert.equal(await sweepSourceAnswers(opened!.database, AT), 1)
    assert.equal(await answers.read(MARIE, 'publikace'), null)
    assert.deepEqual(await answers.read(MARIE, 'zadosti'), {
      cards: '{"cards":[]}',
      receivedAt: recent,
    })
  })
})
