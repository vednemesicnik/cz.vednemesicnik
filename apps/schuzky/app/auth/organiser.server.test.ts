import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createSession } from 'remix/session'
import { describe, it } from 'remix/test'
import type {
  MembershipAnswer,
  MembershipCheck,
} from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'

import type { OrganiserGroupStore } from '../data/organiser-groups.server.ts'
import { askOrganiser, type Organising } from './organiser.server.ts'

const AT = Temporal.Instant.from('2026-12-09T08:00:00Z')
const JAKUB = 'jakub.novak@vednemesicnik.test'

function groupsOf(...emails: string[]): OrganiserGroupStore {
  return {
    add: async () => ({ ok: true }),
    list: async () =>
      emails.map((email, index) => ({ addedAt: AT, email, id: String(index + 1), name: null })),
    recordName: async () => {},
    remove: async () => ({ ok: true }),
  }
}

/** A service answering `answers[group]`, counting the questions, on a clock that can move. */
function organisingWith(answers: Record<string, MembershipAnswer>, groups: string[]) {
  let asked = 0
  let clock = AT
  let check: MembershipCheck = async (_email, group) => {
    asked += 1
    return answers[group] ?? { status: 'unknown-group' }
  }
  let organising: Organising = { check, clock: () => clock, groups: groupsOf(...groups) }
  return {
    get asked() {
      return asked
    },
    later(minutes: number) {
      clock = AT.add({ minutes })
    },
    organising,
  }
}

const MEMBER: MembershipAnswer = { displayName: null, groupName: null, status: 'member' }
const NOT_MEMBER: MembershipAnswer = { groupName: null, status: 'not-member' }

describe('askOrganiser', () => {
  it('says yes for a member of any listed group and keeps it for 10 minutes', async () => {
    let service = organisingWith(
      { 'redakce@vednemesicnik.test': NOT_MEMBER, 'vybor@vednemesicnik.test': MEMBER },
      ['redakce@vednemesicnik.test', 'vybor@vednemesicnik.test'],
    )
    let session = createSession()

    assert.equal(await askOrganiser(service.organising, session, JAKUB), true)
    assert.equal(service.asked, 2)

    service.later(9)
    assert.equal(await askOrganiser(service.organising, session, JAKUB), true)
    assert.equal(service.asked, 2)

    service.later(10)
    await askOrganiser(service.organising, session, JAKUB)
    assert.equal(service.asked, 4)
  })

  it('says no for a member of none, and keeps that for 10 minutes too', async () => {
    let service = organisingWith({ 'vybor@vednemesicnik.test': NOT_MEMBER }, [
      'vybor@vednemesicnik.test',
    ])
    let session = createSession()

    assert.equal(await askOrganiser(service.organising, session, JAKUB), false)
    service.later(9)
    await askOrganiser(service.organising, session, JAKUB)
    assert.equal(service.asked, 1)
  })

  it('counts a "don’t know" as no, and asks again after a minute', async () => {
    let service = organisingWith(
      {
        'redakce@vednemesicnik.test': { status: 'unavailable' },
        'vybor@vednemesicnik.test': NOT_MEMBER,
      },
      ['redakce@vednemesicnik.test', 'vybor@vednemesicnik.test'],
    )
    let session = createSession()

    assert.equal(await askOrganiser(service.organising, session, JAKUB), false)
    assert.equal(service.asked, 2)
    service.later(1)
    await askOrganiser(service.organising, session, JAKUB)
    assert.equal(service.asked, 4)
  })

  it('takes a yes over a "don’t know" in another group', async () => {
    let service = organisingWith(
      {
        'redakce@vednemesicnik.test': { status: 'unavailable' },
        'vybor@vednemesicnik.test': MEMBER,
      },
      ['redakce@vednemesicnik.test', 'vybor@vednemesicnik.test'],
    )

    assert.equal(await askOrganiser(service.organising, createSession(), JAKUB), true)
  })

  it('says no without asking anybody while no group is listed', async () => {
    let service = organisingWith({}, [])

    assert.equal(await askOrganiser(service.organising, createSession(), JAKUB), false)
    assert.equal(service.asked, 0)
  })

  it('never reads an answer kept for another address', async () => {
    let service = organisingWith({ 'vybor@vednemesicnik.test': MEMBER }, [
      'vybor@vednemesicnik.test',
    ])
    let session = createSession()
    await askOrganiser(service.organising, session, JAKUB)

    await askOrganiser(service.organising, session, 'eva.mala@vednemesicnik.test')
    assert.equal(service.asked, 2)
  })
})
