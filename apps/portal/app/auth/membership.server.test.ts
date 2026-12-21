import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  createGroupAnswers,
  RECHECK_AHEAD,
  SETTLED_TTL,
} from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'
import type {
  MembershipAnswer,
  MembershipCheck,
} from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'
import { describe, it } from 'remix/test'

import type { Section, SectionStore } from '../data/sections.server.ts'
import { askMembership, type Groups } from './membership.server.ts'

const START = Temporal.Instant.from('2026-12-21T10:00:00Z')
const JANA = 'jana.novakova@vednemesicnik.test'
const MEMBER: MembershipAnswer = { displayName: null, groupName: null, status: 'member' }
const NOT_MEMBER: MembershipAnswer = { groupName: null, status: 'not-member' }

const SECTIONS: Section[] = [
  { groupEmail: 'vsichni@vednemesicnik.test', id: 'spolek', keepsContent: true, name: 'Spolek' },
  { groupEmail: 'web@vednemesicnik.test', id: 'web', keepsContent: false, name: 'Web' },
]

function unused(): never {
  throw new Error('Reading a membership only lists the sections.')
}

const STORE: SectionStore = {
  add: unused,
  find: unused,
  list: async () => SECTIONS,
  move: unused,
  remove: unused,
  update: unused,
}

/** The sections' groups over `check`, on a clock the test moves. */
function groupsOver(check: MembershipCheck) {
  let at = START
  let answers = createGroupAnswers(check, () => at)
  let groups: Groups = { answers, sections: STORE }
  return {
    idle: () => answers.idle(),
    later(duration: Temporal.Duration) {
      at = at.add(duration)
    },
    async opened() {
      let { sections } = await askMembership(groups, JANA)
      return sections.map((section) => section.id)
    },
  }
}

describe('the membership of whoever keeps working', () => {
  it('is read without waiting while the service is asked again', async () => {
    let isStuck = false
    let asked = 0
    let page = groupsOver(() => {
      asked += 1
      return isStuck ? new Promise(() => {}) : Promise.resolve(MEMBER)
    })
    assert.deepEqual(await page.opened(), ['spolek', 'web'])

    isStuck = true
    page.later(RECHECK_AHEAD)
    assert.deepEqual(await page.opened(), ['spolek', 'web'])
    assert.equal(asked, 4, 'both groups were asked again')
  })

  it('loses a section left meanwhile, after 10 minutes at the latest', async () => {
    for (let pause of [RECHECK_AHEAD, SETTLED_TTL]) {
      let hasLeft = false
      let page = groupsOver(async (_email, group) =>
        hasLeft && group === 'web@vednemesicnik.test' ? NOT_MEMBER : MEMBER,
      )
      await page.opened()
      hasLeft = true
      page.later(pause)
      if (pause === RECHECK_AHEAD) {
        await page.opened()
        await page.idle()
      }
      assert.deepEqual(await page.opened(), ['spolek'])
    }
  })
})
