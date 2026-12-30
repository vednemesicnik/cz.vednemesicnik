import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createFakeMembership } from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'
import { createGroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'
import { describe, it } from 'remix/test'

import { FAKE_ACCOUNTS, FAKE_GROUP, FAKE_GROUPS } from '../fake-people.ts'
import { createAccess } from './access.server.ts'

const EDITOR = FAKE_ACCOUNTS.editor.email

const UNKNOWN_GROUP = 'neznama@vednemesicnik.test'
const OTHER_GROUP = 'vybor@vednemesicnik.test'

function listing(groups: string[]) {
  return { emails: async () => new Set(groups) }
}

/** The rule over the fake service, on a clock the test moves. */
function anAccess(...groups: string[]) {
  let at = Temporal.Instant.from('2026-12-29T09:00:00Z')
  let membership = createFakeMembership(FAKE_GROUPS)
  return {
    access: createAccess(
      createGroupAnswers(membership.check, () => at),
      listing(groups.length === 0 ? [FAKE_GROUP] : groups),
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

    assert.equal((await access.decide(EDITOR)).standing, 'member')
    assert.deepEqual(await access.decide(FAKE_ACCOUNTS.outsider.email), { standing: 'outside' })
  })

  it('stops letting in somebody taken out of the group ten minutes later at the latest', async () => {
    let { access, membership, pass } = anAccess()
    await access.decide(EDITOR)
    membership.setMembers(FAKE_GROUP, [])

    pass(11)

    assert.deepEqual(await access.decide(EDITOR), { standing: 'outside' })
  })

  it('refuses while nobody can say, once the kept answer is over', async () => {
    let { access, membership, pass } = anAccess()
    await access.decide(EDITOR)
    membership.setMode('unavailable')

    pass(11)

    assert.deepEqual(await access.decide(EDITOR), { standing: 'unverified' })
  })

  it('asks anew at a sign-in, whatever is kept', async () => {
    let { access, membership } = anAccess()
    await access.decide(FAKE_ACCOUNTS.outsider.email)
    membership.setMembers(FAKE_GROUP, [FAKE_ACCOUNTS.outsider.email])

    let renewed = await access.decide(FAKE_ACCOUNTS.outsider.email, { renew: true })

    assert.equal(renewed.standing, 'member')
  })

  it('takes a group the service does not know for a mistake of ours, not of the person', async () => {
    let { access } = anAccess(UNKNOWN_GROUP)

    assert.deepEqual(await access.decide(EDITOR), { standing: 'unverified' })
  })

  it('lets in a member of any of the groups, also while another cannot be asked', async () => {
    let { access } = anAccess(UNKNOWN_GROUP, FAKE_GROUP)

    assert.equal((await access.decide(EDITOR)).standing, 'member')
  })

  it('says nobody is outside while one of the groups cannot say so', async () => {
    let { access } = anAccess(UNKNOWN_GROUP, FAKE_GROUP)

    assert.deepEqual(await access.decide(FAKE_ACCOUNTS.outsider.email), { standing: 'unverified' })
  })

  it('takes for outside whoever none of the groups names', async () => {
    let answers = createGroupAnswers(
      async () => ({ groupName: null, status: 'not-member' }),
      () => Temporal.Now.instant(),
    )
    let access = createAccess(answers, listing([FAKE_GROUP, OTHER_GROUP]))

    assert.deepEqual(await access.decide(EDITOR), { standing: 'outside' })
  })

  it('takes everybody for outside without a group, and asks nobody', async () => {
    let answers = createGroupAnswers(
      async () => assert.fail('the service was asked'),
      () => Temporal.Now.instant(),
    )

    assert.deepEqual(await createAccess(answers, listing([])).decide(EDITOR), {
      standing: 'outside',
    })
  })
})
