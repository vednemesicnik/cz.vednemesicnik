import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { createFakeMembership } from './fake-group-membership.server.ts'

const GROUPS = {
  'redakce@vednemesicnik.test': { members: ['eva.mala@vednemesicnik.test'], name: 'Redakce' },
}

describe('the fake group-membership service', () => {
  it('answers as its groups say, and `unknown-group` for a group it does not know', async () => {
    let { check } = createFakeMembership(GROUPS)
    assert.deepEqual(await check('eva.mala@vednemesicnik.test', 'redakce@vednemesicnik.test'), {
      displayName: null,
      groupName: 'Redakce',
      status: 'member',
    })
    assert.deepEqual(await check('jan.novak@vednemesicnik.test', 'redakce@vednemesicnik.test'), {
      groupName: 'Redakce',
      status: 'not-member',
    })
    assert.deepEqual(await check('eva.mala@vednemesicnik.test', 'grafika@vednemesicnik.test'), {
      status: 'unknown-group',
    })
  })

  it('answers every question alike in the mode switched on', async () => {
    let membership = createFakeMembership(GROUPS)
    membership.setMode('unavailable')
    assert.equal(membership.mode, 'unavailable')
    assert.deepEqual(
      await membership.check('eva.mala@vednemesicnik.test', 'redakce@vednemesicnik.test'),
      { status: 'unavailable' },
    )
    membership.setMode('unknown-group')
    assert.deepEqual(
      await membership.check('eva.mala@vednemesicnik.test', 'redakce@vednemesicnik.test'),
      { status: 'unknown-group' },
    )
  })
})
