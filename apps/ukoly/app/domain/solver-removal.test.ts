import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { BoardStanding } from './membership.ts'
import { checkRemoval, removableSolvers } from './solver-removal.ts'

function check(standings: Record<string, BoardStanding>) {
  return checkRemoval(new Map(Object.entries(standings)))
}

describe('taking solvers off a task (14c)', () => {
  it('passes when everybody chosen has left the group', () => {
    assert.deepEqual(check({ eliska: 'not-member', tomas: 'not-member' }), { ok: true })
  })

  it('takes off nobody while one of them is in the group', () => {
    assert.deepEqual(check({ eliska: 'not-member', jana: 'member', tomas: 'member' }), {
      memberIds: ['jana', 'tomas'],
      ok: false,
      reason: 'members',
    })
  })

  it('says first that the service does not know about one of them', () => {
    for (let standing of ['unavailable', 'unknown-group'] as const) {
      assert.deepEqual(check({ jana: 'member', tomas: standing }), { ok: false, reason: 'unknown' })
      assert.deepEqual(check({ tomas: standing }), { ok: false, reason: 'unknown' })
    }
  })

  it('needs somebody chosen', () => {
    assert.deepEqual(check({}), { ok: false, reason: 'nobody' })
  })

  it('offers everybody but the person themself', () => {
    let solvers = [{ id: 'jana' }, { id: 'eliska' }]
    assert.deepEqual(removableSolvers(solvers, 'jana'), [{ id: 'eliska' }])
    assert.deepEqual(removableSolvers(solvers, 'marie'), solvers)
  })
})
