import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createGroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'
import type { MembershipAnswer } from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'
import { describe, it } from 'remix/test'

import { TEST_DOMAIN } from '../test-app.server.ts'
import { createProofreaderStanding } from './proofreader-standing.server.ts'

const PROOFREADERS = 'korektori@vednemesicnik.test'
const JAKUB = 'jakub.novak@vednemesicnik.test'

const MEMBER: MembershipAnswer = { displayName: null, groupName: null, status: 'member' }
const NOT_MEMBER: MembershipAnswer = { groupName: null, status: 'not-member' }

/** A standing over `address`, with a membership service that answers `answer` and counts its asks. */
function standingOf(address: string | null, answer: (email: string) => MembershipAnswer) {
  let asks: string[] = []
  let answers = createGroupAnswers(async (email, group) => {
    asks.push(`${email} ${group}`)
    return answer(email)
  })
  let standing = createProofreaderStanding({
    answers,
    domain: TEST_DOMAIN,
    proofreadersAddress: async () => address,
  })
  return { asks, standing }
}

describe('the proofreader standing', () => {
  it('takes the proofreaders address itself without asking, and nobody off the domain', async () => {
    let { asks, standing } = standingOf('Korektori@VedneMesicnik.test', () => MEMBER)
    assert.equal(await standing('KOREKTORI@vednemesicnik.test'), 'proofreader')
    assert.equal(await standing('tereza.vlkova@external.test'), 'not-proofreader')
    assert.deepEqual(asks, [])
  })

  it('takes a member of the address, and nobody else', async () => {
    let { asks, standing } = standingOf(PROOFREADERS, (email) =>
      email === JAKUB ? MEMBER : NOT_MEMBER,
    )
    assert.equal(await standing(JAKUB), 'proofreader')
    assert.equal(await standing('eva.mala@vednemesicnik.test'), 'not-proofreader')
    assert.deepEqual(asks, [
      `${JAKUB} ${PROOFREADERS}`,
      `eva.mala@vednemesicnik.test ${PROOFREADERS}`,
    ])
  })

  it('makes nobody a proofreader while no address is set', async () => {
    let { asks, standing } = standingOf(null, () => MEMBER)
    assert.equal(await standing(JAKUB), 'not-proofreader')
    assert.deepEqual(asks, [])
  })

  it('takes an address the service does not know as a no, and a silent service as unknown', async () => {
    let unknown = standingOf(PROOFREADERS, () => ({ status: 'unknown-group' }))
    assert.equal(await unknown.standing(JAKUB), 'not-proofreader')
    let silent = standingOf(PROOFREADERS, () => ({ status: 'unavailable' }))
    assert.equal(await silent.standing(JAKUB), 'unknown')
  })
})
