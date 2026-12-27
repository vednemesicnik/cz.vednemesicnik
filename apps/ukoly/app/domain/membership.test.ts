import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { Board } from '../data/boards.server.ts'
import { boardAccess, membershipOf } from './membership.ts'

function board(name: string): Board {
  return {
    addedAt: Temporal.Instant.from('2026-12-01T10:00:00Z'),
    addedBy: 'Marie Horáková',
    closedAt: null,
    groupEmail: `${name}@vednemesicnik.test`,
    hadTask: false,
    id: name,
    key: name,
    name,
  }
}

const REDAKCE = board('redakce')
const SPOLEK = board('spolek')
const MEMBER = { displayName: null, groupName: null, status: 'member' } as const
const NOT_MEMBER = { groupName: null, status: 'not-member' } as const
const UNAVAILABLE = { status: 'unavailable' } as const
const UNKNOWN_GROUP = { status: 'unknown-group' } as const

const READER = { isAdmin: false }
const ADMINISTRATOR = { isAdmin: true }

describe('membershipOf', () => {
  it('holds the boards whose group answered member, in their order', () => {
    let membership = membershipOf([REDAKCE, SPOLEK], [MEMBER, MEMBER])

    assert.deepEqual(membership.boards, [REDAKCE, SPOLEK])
    assert.equal(membership.isUnsettled, false)
  })

  it('opens nothing for a group the service does not know', () => {
    let membership = membershipOf([REDAKCE, SPOLEK], [UNKNOWN_GROUP, NOT_MEMBER])

    assert.deepEqual(membership.boards, [])
    assert.equal(membership.isUnsettled, false)
  })

  it('says unsettled when a group could not be checked, and keeps what did answer', () => {
    let membership = membershipOf([REDAKCE, SPOLEK], [MEMBER, UNAVAILABLE])

    assert.deepEqual(membership.boards, [REDAKCE])
    assert.equal(membership.isUnsettled, true)
  })
})

describe('boardAccess', () => {
  it('opens a board to its members and to every administrator', () => {
    for (let answer of [NOT_MEMBER, UNAVAILABLE, UNKNOWN_GROUP]) {
      let membership = membershipOf([SPOLEK], [answer])
      assert.equal(boardAccess(membership, SPOLEK, ADMINISTRATOR), 'open', answer.status)
    }
    assert.equal(boardAccess(membershipOf([SPOLEK], [MEMBER]), SPOLEK, READER), 'open')
  })

  it('tells a group that could not be checked from one the person is not in', () => {
    assert.equal(boardAccess(membershipOf([SPOLEK], [UNAVAILABLE]), SPOLEK, READER), 'unsure')
    assert.equal(boardAccess(membershipOf([SPOLEK], [NOT_MEMBER]), SPOLEK, READER), 'none')
    assert.equal(boardAccess(membershipOf([SPOLEK], [UNKNOWN_GROUP]), SPOLEK, READER), 'none')
  })

  it('tells a foreign board from an unknown key neither way', () => {
    for (let [answer, access] of [
      [NOT_MEMBER, 'none'],
      [UNAVAILABLE, 'unsure'],
    ] as const) {
      let membership = membershipOf([REDAKCE, SPOLEK], [answer, NOT_MEMBER])
      for (let board of [REDAKCE, SPOLEK, null]) {
        assert.equal(boardAccess(membership, board, READER), access)
      }
      assert.equal(boardAccess(membership, null, ADMINISTRATOR), 'none')
    }
  })
})
