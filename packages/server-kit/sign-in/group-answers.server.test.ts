import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { createGroupAnswers, MAX_KEPT } from './group-answers.server.ts'
import type { MembershipAnswer, MembershipCheck } from './group-membership.server.ts'

const JANA = 'jana.novakova@vednemesicnik.test'
const SPOLEK = 'vsichni@vednemesicnik.test'
const START = Temporal.Instant.from('2026-12-17T10:00:00Z')

/** A service that answers `answer` and counts the questions, on a clock the test moves. */
function setUp(answer: MembershipAnswer) {
  let at = START
  let asked = 0
  let check: MembershipCheck = async () => {
    asked += 1
    return answer
  }
  let answers = createGroupAnswers(check, () => at)
  return {
    answers,
    asked: () => asked,
    later(seconds: number) {
      at = at.add({ seconds })
    },
  }
}

describe('createGroupAnswers', () => {
  it('keeps a member answer 10 minutes, then asks again', async () => {
    let setup = setUp({ displayName: null, groupName: 'Spolek', status: 'member' })

    await setup.answers.ask(JANA, SPOLEK)
    setup.later(9 * 60 + 59)
    await setup.answers.ask(JANA, SPOLEK)
    assert.equal(setup.asked(), 1)

    setup.later(1)
    await setup.answers.ask(JANA, SPOLEK)
    assert.equal(setup.asked(), 2)
  })

  it('keeps a failure 1 minute', async () => {
    let setup = setUp({ status: 'unavailable' })

    await setup.answers.ask(JANA, SPOLEK)
    setup.later(59)
    await setup.answers.ask(JANA, SPOLEK)
    assert.equal(setup.asked(), 1)

    setup.later(1)
    await setup.answers.ask(JANA, SPOLEK)
    assert.equal(setup.asked(), 2)
  })

  it('keys the answer by the address and the group, whatever their case', async () => {
    let setup = setUp({ groupName: null, status: 'not-member' })

    await setup.answers.ask(JANA, SPOLEK)
    await setup.answers.ask(JANA.toUpperCase(), SPOLEK.toUpperCase())
    await setup.answers.ask(JANA, 'sefredaktorstvo@vednemesicnik.test')
    assert.equal(setup.asked(), 2)
  })

  it('shares one question between askers while it waits', async () => {
    let setup = setUp({ groupName: null, status: 'not-member' })

    await Promise.all([setup.answers.ask(JANA, SPOLEK), setup.answers.ask(JANA, SPOLEK)])
    assert.equal(setup.asked(), 1)
  })

  it('asks a kept failure again on a retry, once it is 10 seconds old', async () => {
    let setup = setUp({ status: 'unavailable' })

    await setup.answers.ask(JANA, SPOLEK)
    setup.later(9)
    await setup.answers.ask(JANA, SPOLEK, { retry: true })
    assert.equal(setup.asked(), 1)

    setup.later(1)
    await setup.answers.ask(JANA, SPOLEK, { retry: true })
    assert.equal(setup.asked(), 2)
  })

  it('keeps a settled answer through a retry', async () => {
    let setup = setUp({ groupName: null, status: 'not-member' })

    await setup.answers.ask(JANA, SPOLEK)
    setup.later(60)
    await setup.answers.ask(JANA, SPOLEK, { retry: true })
    assert.equal(setup.asked(), 1)
  })

  it('takes a check that throws for a service that does not answer', async () => {
    let answers = createGroupAnswers(async () => {
      throw new Error('network')
    })

    assert.deepEqual(await answers.ask(JANA, SPOLEK), { status: 'unavailable' })
  })

  it('keeps at most MAX_KEPT answers, forgetting the oldest first', async () => {
    let service = setUp({ groupName: null, status: 'not-member' })
    for (let index = 0; index <= MAX_KEPT; index += 1) {
      await service.answers.ask(`clen${index}@vednemesicnik.test`, SPOLEK)
    }
    assert.equal(service.asked(), MAX_KEPT + 1)
    await service.answers.ask(`clen${MAX_KEPT}@vednemesicnik.test`, SPOLEK)
    assert.equal(service.asked(), MAX_KEPT + 1, 'the newest is still kept')
    await service.answers.ask('clen0@vednemesicnik.test', SPOLEK)
    assert.equal(service.asked(), MAX_KEPT + 2, 'the oldest was forgotten')
  })
})
