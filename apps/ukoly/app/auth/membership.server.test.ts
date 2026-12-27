import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  createGroupAnswers,
  RETRY_FLOOR,
  SETTLED_TTL,
} from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'
import { createFakeMembership } from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'
import { describe, it } from 'remix/test'

import type { Board, BoardStore } from '../data/boards.server.ts'
import { askMembership, type Groups } from './membership.server.ts'

const JANA = 'jana.novakova@vednemesicnik.test'
const SPOLEK: Board = {
  addedAt: Temporal.Instant.from('2026-12-01T10:00:00Z'),
  addedBy: 'Pavel Nový',
  closedAt: null,
  groupEmail: 'vsichni@vednemesicnik.test',
  hadTask: false,
  id: 'spolek',
  key: 'spolek',
  name: 'Spolek',
}

/** Jana in the board's group, over a service the test switches and a clock it moves. */
function startGroups() {
  let at = Temporal.Instant.from('2026-12-26T10:00:00Z')
  let service = createFakeMembership({ [SPOLEK.groupEmail]: { members: [JANA], name: null } })
  let groups: Groups = {
    answers: createGroupAnswers(service.check, () => at),
    boards: { list: async () => [SPOLEK] } as Partial<BoardStore> as BoardStore,
  }
  return {
    ask: (options?: { retry: boolean }) => askMembership(groups, JANA, options),
    later(duration: Temporal.Duration) {
      at = at.add(duration)
    },
    service,
  }
}

describe('askMembership', () => {
  it('asks again past a kept "don’t know" on Zkusit znovu alone', async () => {
    let { ask, later, service } = startGroups()
    service.setMode('unavailable')
    assert.equal((await ask()).isUnsettled, true)

    service.setMode('answers')
    later(RETRY_FLOOR)
    assert.equal((await ask()).isUnsettled, true)
    assert.deepEqual((await ask({ retry: true })).boards, [SPOLEK])
  })

  it('closes a board to somebody who left its group within ten minutes', async () => {
    let { ask, later, service } = startGroups()
    assert.deepEqual((await ask()).boards, [SPOLEK])

    service.setMembers(SPOLEK.groupEmail, [])
    later(SETTLED_TTL)
    assert.deepEqual((await ask()).boards, [])
  })
})
