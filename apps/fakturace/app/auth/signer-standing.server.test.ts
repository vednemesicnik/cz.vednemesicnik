import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createFakeMembership } from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'
import { createGroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'
import { describe, it } from 'remix/test'

import { FAKE_ACCOUNTS, FAKE_GROUP, FAKE_GROUPS } from '../fake-people.ts'
import { createSignerStanding } from './signer-standing.server.ts'

const SIGNER = FAKE_ACCOUNTS.editor.email
const UNKNOWN_GROUP = 'neznama@vednemesicnik.test'

function asking(groups: string[]) {
  let membership = createFakeMembership(FAKE_GROUPS)
  let ask = createSignerStanding(createGroupAnswers(membership.check), {
    emails: async () => new Set(groups),
  })
  return { ask, membership }
}

describe('where the signer stands', () => {
  it('is a member of any one group, a group the service does not know beside it', async () => {
    let { ask } = asking([UNKNOWN_GROUP, FAKE_GROUP])

    assert.equal(await ask(SIGNER), 'member')
  })

  it('is outside without a group, in none, and in one that is not on the domain', async () => {
    for (let groups of [[], [UNKNOWN_GROUP]]) {
      assert.equal(await asking(groups).ask(SIGNER), 'outside', groups.join())
    }
    assert.equal(await asking([FAKE_GROUP]).ask(FAKE_ACCOUNTS.outsider.email), 'outside')
  })

  it('is seen outside right after leaving, whatever was answered a moment ago', async () => {
    let { ask, membership } = asking([FAKE_GROUP])
    await ask(SIGNER)
    membership.setMembers(FAKE_GROUP, [])

    assert.equal(await ask(SIGNER), 'outside')
  })

  it('is unverified while the service does not answer', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let { ask, membership } = asking([FAKE_GROUP])
    membership.setMode('unavailable')

    assert.equal(await ask(SIGNER), 'unverified')
  })
})
