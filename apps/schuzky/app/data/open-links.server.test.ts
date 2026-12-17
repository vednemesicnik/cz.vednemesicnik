import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { sql } from 'remix/data-table'
import { after, beforeEach, describe, it } from 'remix/test'

import { MAX_INVITEES } from '../domain/public/invitees.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createMeetingStore, type MeetingStore, type NewMeeting } from './meetings.server.ts'
import { createOpenLinkStore, type OpenLinkStore } from './open-links.server.ts'

const AT = Temporal.Instant.from('2026-12-01T10:00:00Z')
const JAKUB = 'jakub.novak@vednemesicnik.test'
const EVA = 'eva.kralova@vednemesicnik.test'
const KAREL = 'karel.cerny@vednemesicnik.test'

let opened: OpenDatabase | undefined
let meetings: MeetingStore
let links: OpenLinkStore
let counter = 0

function meeting(overrides: Partial<NewMeeting> = {}): NewMeeting {
  counter += 1
  return {
    areVotesVisible: true,
    at: AT,
    deadline: Temporal.PlainDate.from('2026-12-07'),
    description: '',
    durationMinutes: 90,
    hasMeet: false,
    hasOpenLink: false,
    invitees: [
      { email: JAKUB, kind: 'domain', name: 'Jakub Novák', viaGroup: null },
      { email: EVA, kind: 'domain', name: 'Eva Králová', viaGroup: null },
    ],
    organiser: JAKUB,
    place: '',
    slots: [Temporal.PlainDateTime.from('2026-12-08T18:00')],
    submissionKey: `submission-${counter}-abcdefgh`,
    title: 'Redakční rada · prosinec',
    ...overrides,
  }
}

async function created(overrides: Partial<NewMeeting> = {}): Promise<string> {
  let result = await meetings.create(meeting(overrides))
  assert.equal(result.status, 'created')
  return result.status === 'created' ? result.key : ''
}

async function rows(query: ReturnType<typeof sql>): Promise<Record<string, unknown>[]> {
  return (await opened!.database.exec(query)).rows ?? []
}

describe('the open link', () => {
  beforeEach(async () => {
    await opened?.close()
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    meetings = createMeetingStore(opened.database)
    links = createOpenLinkStore(opened.database)
  })

  after(async () => {
    await opened?.close()
  })

  it('is made with the meeting when asked for, its key 32 random bytes kept in plain', async () => {
    let key = await created({ hasOpenLink: true, invitees: [meeting().invitees[0]!] })
    let found = await meetings.find(key, AT)
    assert.ok(found?.openLink)
    assert.match(found.openLink.key, /^[A-Za-z0-9_-]{43}$/)
    assert.equal(found.openLink.createdAt.equals(AT), true)
    assert.deepEqual(await links.find(key, found.openLink.key), { status: 'open' })

    let without = await created()
    assert.equal((await meetings.find(without, AT))?.openLink, null)
  })

  it('is turned on once: a second turning on finds it and writes nothing', async () => {
    let key = await created()
    let first = await links.open({ at: AT, meetingKey: key })
    let second = await links.open({ areVotesVisible: false, at: AT, meetingKey: key })
    assert.equal(first.status, 'opened')
    assert.equal(second.status, 'already')
    assert.equal(second.link.key, first.link.key)
    assert.equal((await meetings.find(key, AT))?.areVotesVisible, true)
    assert.equal((await rows(sql`SELECT * FROM open_links`)).length, 1)
  })

  it('hides the votes with it when the dialog’s choice was left unchecked', async () => {
    let key = await created()
    await links.open({ areVotesVisible: false, at: AT, meetingKey: key })
    assert.equal((await meetings.find(key, AT))?.areVotesVisible, false)
  })

  it('is issued again only in place of the link the dialog showed, the old one replaced', async () => {
    let key = await created({ hasOpenLink: true })
    let old = (await meetings.find(key, AT))!.openLink!
    assert.equal(await links.reissue({ at: AT, meetingKey: key, replacing: old.id }), 'done')
    let fresh = (await meetings.find(key, AT))!.openLink!
    assert.notEqual(fresh.key, old.key)
    assert.deepEqual(await links.find(key, old.key), { status: 'replaced' })

    /* A second tab still showing the old link writes nothing: no third link. */
    assert.equal(await links.reissue({ at: AT, meetingKey: key, replacing: old.id }), 'changed')
    assert.equal(await links.turnOff({ at: AT, meetingKey: key, replacing: old.id }), 'changed')
    assert.equal((await meetings.find(key, AT))!.openLink!.key, fresh.key)
    assert.equal((await rows(sql`SELECT * FROM open_links`)).length, 2)
  })

  it('is turned off, after which nothing is issued nor turned off again', async () => {
    let key = await created({ hasOpenLink: true })
    let link = (await meetings.find(key, AT))!.openLink!
    assert.equal(await links.turnOff({ at: AT, meetingKey: key, replacing: link.id }), 'done')
    assert.equal((await meetings.find(key, AT))!.openLink, null)
    assert.deepEqual(await links.find(key, link.key), { status: 'off' })
    assert.equal(await links.reissue({ at: AT, meetingKey: key, replacing: link.id }), 'off')
    assert.equal(await links.turnOff({ at: AT, meetingKey: key, replacing: link.id }), 'off')
  })

  it('never opens a meeting other than its own, nor a key of the wrong shape', async () => {
    let one = await created({ hasOpenLink: true })
    let other = await created()
    let link = (await meetings.find(one, AT))!.openLink!
    assert.equal(await links.find(other, link.key), null)
    assert.equal(await links.find(one, link.key.slice(0, 20)), null)
  })

  it('makes a member an invitee who came through it, once, counting the 60', async () => {
    let key = await created({ hasOpenLink: true })
    let link = (await meetings.find(key, AT))!.openLink!
    let join = { at: AT, email: KAREL, key: link.key, meetingKey: key, name: 'Karel Černý' }
    assert.equal(await links.join(join), 'joined')
    assert.equal(await links.join(join), 'invited')
    assert.equal(await links.join({ ...join, email: EVA }), 'invited')

    let found = (await meetings.find(key, AT))!
    let karel = found.invitees.find((each) => each.email === KAREL)
    assert.equal(karel?.arrivedVia, 'open-link')
    assert.equal(karel?.kind, 'domain')
    assert.equal(karel?.name, 'Karel Černý')
    assert.equal(found.invitees.find((each) => each.email === EVA)?.arrivedVia, 'invitation')

    for (let index = found.invitees.length; index < MAX_INVITEES; index += 1) {
      await opened!.database.exec(
        sql`INSERT INTO people (email, kind) VALUES (${`clen-${index}@vednemesicnik.test`}, 'domain')`,
      )
      await opened!.database.exec(
        sql`INSERT INTO invitees (id, meeting_key, email)
          VALUES (${newRowId()}, ${key}, ${`clen-${index}@vednemesicnik.test`})`,
      )
    }
    assert.equal(await links.join({ ...join, email: 'posledni@vednemesicnik.test' }), 'full')
  })

  it('takes nobody in through a link that no longer holds or once voting is over', async () => {
    let key = await created({ hasOpenLink: true })
    let link = (await meetings.find(key, AT))!.openLink!
    let join = { at: AT, email: KAREL, key: link.key, meetingKey: key, name: null }

    await opened!.database.exec(sql`UPDATE meetings SET state = 'pick' WHERE key = ${key}`)
    assert.equal(await links.join(join), 'closed')
    await opened!.database.exec(sql`UPDATE meetings SET state = 'voting' WHERE key = ${key}`)
    /* The day after the deadline, read as PickDate with nothing written. */
    let dayAfter = Temporal.Instant.from('2026-12-08T09:00:00Z')
    assert.equal(await links.join({ ...join, at: dayAfter }), 'closed')

    await links.reissue({ at: AT, meetingKey: key, replacing: link.id })
    assert.equal(await links.join(join), 'closed')
    assert.equal((await meetings.find(key, AT))!.invitees.length, 2)
  })
})
