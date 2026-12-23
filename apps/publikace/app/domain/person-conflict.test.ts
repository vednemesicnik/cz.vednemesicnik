import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { findConflict } from './person-conflict.ts'
import type { RosterPerson } from './roster.ts'

function person(name: string, rest: Partial<RosterPerson> = {}): RosterPerson {
  return {
    cameOn: null,
    changedAt: Temporal.Instant.from('2026-12-21T09:00:00Z'),
    changedBy: null,
    emails: [],
    id: name,
    isInNewsroom: true,
    joinedOn: null,
    leftOn: null,
    name,
    roles: [],
    ...rest,
  }
}

describe('whom the roster already has', () => {
  let eva = person('Eva Adamová', { emails: ['eva@vednemesicnik.test', 'eva@external.test'] })
  let jan = person('Jan Říha', { emails: ['jan@external.test'], isInNewsroom: false })
  let unknown = person('Petr Malý')

  it('says whose each taken address is, in the newsroom or outside it, whatever the name', () => {
    let emails = ['nova@external.test', 'jan@external.test', 'eva@external.test']
    for (let name of ['Jan Říha', 'Jana Nová']) {
      assert.deepEqual(findConflict([eva, jan, unknown], { emails, name }), {
        kind: 'email-taken',
        taken: [
          { email: 'jan@external.test', isInNewsroom: false, name: 'Jan Říha' },
          { email: 'eva@external.test', isInNewsroom: true, name: 'Eva Adamová' },
        ],
      })
    }
  })

  it('takes one name without an address on either side for one person', () => {
    let conflict = { kind: 'same-name', same: { isInNewsroom: true, name: 'Petr Malý' } }
    assert.deepEqual(findConflict([jan, unknown], { emails: [], name: 'Petr Malý' }), conflict)
    assert.deepEqual(findConflict([unknown], { emails: [], name: 'Petr Ma\u200blý' }), conflict)
    assert.equal(findConflict([unknown], { emails: [], name: 'Petr Maly' }), null)
  })

  it('lets a namesake be somebody else where one of them has an address', () => {
    assert.equal(findConflict([jan], { emails: ['riha@external.test'], name: 'Jan Říha' }), null)
    assert.equal(findConflict([jan], { emails: [], name: 'Jan Říha' }), null)
    assert.equal(
      findConflict([unknown], { emails: ['petr@external.test'], name: 'Petr Malý' }),
      null,
    )
  })
})
