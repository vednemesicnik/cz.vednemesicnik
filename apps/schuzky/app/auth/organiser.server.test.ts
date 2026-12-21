import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import { createGroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'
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
function organisingWith(answers: Record<string, MembershipAnswer>, listed: string[]) {
  let asked = 0
  let clock = AT
  let check: MembershipCheck = async (_email, group) => {
    asked += 1
    return answers[group] ?? { status: 'unknown-group' }
  }
  let groupAnswers = createGroupAnswers(check, () => clock)
  let organising: Organising = { answers: groupAnswers, groups: groupsOf(...listed) }
  return {
    answers,
    get asked() {
      return asked
    },
    idle: () => groupAnswers.idle(),
    later(minutes: number) {
      clock = AT.add({ minutes })
    },
    organising,
  }
}

const REDAKCE = 'redakce@vednemesicnik.test'
const VYBOR = 'vybor@vednemesicnik.test'
const MEMBER: MembershipAnswer = { displayName: null, groupName: null, status: 'member' }
const NOT_MEMBER: MembershipAnswer = { groupName: null, status: 'not-member' }

describe('askOrganiser', () => {
  it('says yes for a member of any listed group, and no for a member of none', async () => {
    let member = organisingWith({ [REDAKCE]: NOT_MEMBER, [VYBOR]: MEMBER }, [REDAKCE, VYBOR])
    assert.equal(await askOrganiser(member.organising, JAKUB), true)
    assert.equal(member.asked, 2)

    let stranger = organisingWith({ [VYBOR]: NOT_MEMBER }, [VYBOR])
    assert.equal(await askOrganiser(stranger.organising, JAKUB), false)
  })

  it('takes a member who left for one until the next answer, asked from 5 minutes on', async () => {
    let service = organisingWith({ [VYBOR]: MEMBER }, [VYBOR])
    assert.equal(await askOrganiser(service.organising, JAKUB), true)

    service.answers[VYBOR] = NOT_MEMBER
    service.later(4)
    assert.equal(await askOrganiser(service.organising, JAKUB), true)
    assert.equal(service.asked, 1)

    service.later(5)
    assert.equal(await askOrganiser(service.organising, JAKUB), true)
    await service.idle()
    assert.equal(await askOrganiser(service.organising, JAKUB), false)
    assert.equal(service.asked, 2)
  })

  it('never takes a member who left for one after 10 minutes', async () => {
    let service = organisingWith({ [VYBOR]: MEMBER }, [VYBOR])
    await askOrganiser(service.organising, JAKUB)
    service.answers[VYBOR] = NOT_MEMBER
    service.later(10)
    assert.equal(await askOrganiser(service.organising, JAKUB), false)
  })

  it('counts a "don’t know" as no, and asks again after a minute', async () => {
    let service = organisingWith({ [REDAKCE]: { status: 'unavailable' }, [VYBOR]: NOT_MEMBER }, [
      REDAKCE,
      VYBOR,
    ])
    assert.equal(await askOrganiser(service.organising, JAKUB), false)
    service.answers[REDAKCE] = MEMBER
    assert.equal(await askOrganiser(service.organising, JAKUB), false)
    service.later(1)
    assert.equal(await askOrganiser(service.organising, JAKUB), true)
    assert.equal(service.asked, 3)
  })

  it('says yes without waiting for another group that does not answer', async () => {
    let answers = createGroupAnswers((_email, group) =>
      group === VYBOR ? Promise.resolve(MEMBER) : new Promise(() => {}),
    )
    let organising = { answers, groups: groupsOf(REDAKCE, VYBOR) }
    assert.equal(await askOrganiser(organising, JAKUB), true)
  })

  it('follows the list at once: a group taken off it gives nothing any more', async () => {
    let service = organisingWith({ [VYBOR]: MEMBER }, [VYBOR])
    assert.equal(await askOrganiser(service.organising, JAKUB), true)
    let shorter = { ...service.organising, groups: groupsOf() }
    assert.equal(await askOrganiser(shorter, JAKUB), false)
    assert.equal(service.asked, 1)
  })

  it('asks the service at a sign-in, whatever answer is kept', async () => {
    let service = organisingWith({ [VYBOR]: NOT_MEMBER }, [VYBOR])
    await askOrganiser(service.organising, JAKUB)
    service.answers[VYBOR] = MEMBER
    assert.equal(await askOrganiser(service.organising, JAKUB, { renew: true }), true)
    assert.equal(await askOrganiser(service.organising, JAKUB), true)
    assert.equal(service.asked, 2)
  })

  it('never reads an answer kept for another address', async () => {
    let service = organisingWith({ [VYBOR]: MEMBER }, [VYBOR])
    await askOrganiser(service.organising, JAKUB)
    await askOrganiser(service.organising, 'eva.mala@vednemesicnik.test')
    assert.equal(service.asked, 2)
  })
})
