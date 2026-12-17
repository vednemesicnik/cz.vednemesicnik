import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { Section } from '../data/sections.server.ts'
import { canKeep, membershipOf } from './membership.ts'

const REDAKCE: Section = {
  groupEmail: 'sefredaktorstvo@vednemesicnik.test',
  id: 'credakce000000000000000a',
  keepsContent: false,
  name: 'Redakce',
}
const SPOLEK: Section = {
  groupEmail: 'vsichni@vednemesicnik.test',
  id: 'cspolek00000000000000000',
  keepsContent: true,
  name: 'Spolek',
}
const MEMBER = { displayName: null, groupName: null, status: 'member' } as const
const NOT_MEMBER = { groupName: null, status: 'not-member' } as const

describe('membershipOf', () => {
  it('opens the sections whose group answered member, in their order', () => {
    let membership = membershipOf([REDAKCE, SPOLEK], [MEMBER, MEMBER])

    assert.deepEqual(membership.sections, [REDAKCE, SPOLEK])
    assert.equal(membership.isUnsettled, false)
    assert.equal(membership.keepsContent, true)
  })

  it('opens nothing for a group the service does not know', () => {
    let membership = membershipOf([REDAKCE, SPOLEK], [{ status: 'unknown-group' }, NOT_MEMBER])

    assert.deepEqual(membership.sections, [])
    assert.equal(membership.isUnsettled, false)
  })

  it('says unsettled when a group could not be checked, and keeps what did answer', () => {
    let membership = membershipOf([REDAKCE, SPOLEK], [MEMBER, { status: 'unavailable' }])

    assert.deepEqual(membership.sections, [REDAKCE])
    assert.equal(membership.isUnsettled, true)
    assert.equal(membership.keepsContent, false)
  })
})

describe('canKeep', () => {
  it('lets a member of the association keep a section of their own group', () => {
    let membership = membershipOf([REDAKCE, SPOLEK], [MEMBER, MEMBER])

    assert.equal(canKeep(membership, REDAKCE.id), true)
    assert.equal(canKeep(membership, null), true)
  })

  it('keeps out a member of the association from a section of another group', () => {
    let membership = membershipOf([REDAKCE, SPOLEK], [NOT_MEMBER, MEMBER])

    assert.equal(canKeep(membership, REDAKCE.id), false)
  })

  it('keeps out somebody outside the association, also in their own section', () => {
    let membership = membershipOf([REDAKCE, SPOLEK], [MEMBER, NOT_MEMBER])

    assert.equal(canKeep(membership, REDAKCE.id), false)
    assert.equal(canKeep(membership, null), false)
  })
})
