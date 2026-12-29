import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createFakeMembership } from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'
import { createGroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'
import { describe, it } from 'remix/test'

import { FAKE_ACCOUNTS, FAKE_GROUP, FAKE_GROUPS } from '../fake-people.ts'
import { createAccess } from './access.server.ts'

const EDITOR = FAKE_ACCOUNTS.editor.email

/** The rule over the fake service, on a clock the test moves. */
function anAccess(group = FAKE_GROUP) {
  let at = Temporal.Instant.from('2026-12-29T09:00:00Z')
  let membership = createFakeMembership(FAKE_GROUPS)
  return {
    access: createAccess(
      createGroupAnswers(membership.check, () => at),
      group,
    ),
    membership,
    pass(minutes: number) {
      at = at.add({ minutes })
    },
  }
}

describe('createAccess', () => {
  it('lets in whoever the group names, and nobody else', async () => {
    let { access } = anAccess()

    assert.equal((await access.decide(EDITOR)).allowed, true)
    assert.deepEqual(await access.decide(FAKE_ACCOUNTS.outsider.email), {
      allowed: false,
      reason: 'notlisted',
    })
  })

  it('stops letting in somebody taken out of the group ten minutes later at the latest', async () => {
    let { access, membership, pass } = anAccess()
    await access.decide(EDITOR)
    membership.setMembers(FAKE_GROUP, [])

    pass(11)

    assert.deepEqual(await access.decide(EDITOR), { allowed: false, reason: 'notlisted' })
  })

  it('refuses while nobody can say, once the kept answer is over', async () => {
    let { access, membership, pass } = anAccess()
    await access.decide(EDITOR)
    membership.setMode('unavailable')

    pass(11)

    assert.deepEqual(await access.decide(EDITOR), { allowed: false, reason: 'unavailable' })
  })

  it('asks anew at a sign-in, whatever is kept', async () => {
    let { access, membership } = anAccess()
    await access.decide(FAKE_ACCOUNTS.outsider.email)
    membership.setMembers(FAKE_GROUP, [FAKE_ACCOUNTS.outsider.email])

    let renewed = await access.decide(FAKE_ACCOUNTS.outsider.email, { renew: true })

    assert.equal(renewed.allowed, true)
  })

  it('takes a group the service does not know for a mistake of ours, not of the person', async (testContext) => {
    let logged = testContext.mock.method(console, 'error', () => {})
    let { access } = anAccess('neznama@vednemesicnik.test')

    assert.deepEqual(await access.decide(EDITOR), { allowed: false, reason: 'unavailable' })
    assert.equal(logged.mock.calls.length, 1)
  })

  it('lets nobody in without a group, and asks nobody', async () => {
    let access = createAccess(
      createGroupAnswers(
        async () => {
          throw new Error('asked')
        },
        () => Temporal.Now.instant(),
      ),
      '',
    )

    assert.deepEqual(await access.decide(EDITOR), { allowed: false, reason: 'unavailable' })
  })
})
