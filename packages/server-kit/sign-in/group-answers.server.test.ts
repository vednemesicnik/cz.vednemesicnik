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

  it('takes a check that throws for a service that does not answer, and logs it', async (testContext) => {
    let logged = testContext.mock.method(console, 'error', () => {})
    let answers = createGroupAnswers(async () => {
      throw new Error('network')
    })

    assert.deepEqual(await answers.ask(JANA, SPOLEK), { status: 'unavailable' })
    assert.equal(logged.mock.calls.length, 1)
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

const MEMBER: MembershipAnswer = { displayName: null, groupName: 'Spolek', status: 'member' }
const NOT_MEMBER: MembershipAnswer = { groupName: 'Spolek', status: 'not-member' }
const UNAVAILABLE: MembershipAnswer = { status: 'unavailable' }

/** A service that answers a question only when the test says so, on a clock the test moves. */
function setUpSlow() {
  let at = START
  let waiting: ((answer: MembershipAnswer) => void)[] = []
  let asked = 0
  let answers = createGroupAnswers(
    () => {
      asked += 1
      return new Promise((resolve) => waiting.push(resolve))
    },
    () => at,
  )
  let ask = (options?: { renew?: boolean; retry?: boolean }) => answers.ask(JANA, SPOLEK, options)
  /** Answers every question under way and lets the store take it. */
  let answer = async (given: MembershipAnswer) => {
    for (let resolve of waiting.splice(0)) resolve(given)
    await answers.idle()
  }
  return {
    answer,
    answers,
    ask,
    asked: () => asked,
    /** Asks the first question and has it answered, both at once. */
    async first(given: MembershipAnswer) {
      let pending = ask()
      await answer(given)
      assert.deepEqual(await pending, given)
    },
    later(duration: { minutes?: number; seconds?: number }) {
      at = at.add(duration)
    },
  }
}

describe('an answer asked again ahead of its end', () => {
  it('is returned without waiting from 5 minutes on, and the next one takes its place', async () => {
    let service = setUpSlow()
    await service.first(MEMBER)

    service.later({ minutes: 4, seconds: 59 })
    assert.deepEqual(await service.ask(), MEMBER)
    assert.equal(service.asked(), 1)

    service.later({ seconds: 1 })
    assert.deepEqual(await service.ask(), MEMBER, 'the service has not answered yet')
    assert.equal(service.asked(), 2)

    await service.answer(NOT_MEMBER)
    assert.deepEqual(await service.ask(), NOT_MEMBER, 'a no takes effect with the next request')
    assert.equal(service.asked(), 2)
  })

  it('never waits for whoever asks every few minutes', async () => {
    let service = setUpSlow()
    await service.first(MEMBER)
    for (let round = 0; round < 10; round += 1) {
      service.later({ minutes: 4 })
      assert.deepEqual(await service.ask(), MEMBER)
      await service.answer(MEMBER)
    }
  })

  it('is asked about once, however many requests come meanwhile', async () => {
    let service = setUpSlow()
    await service.first(MEMBER)
    service.later({ minutes: 5 })
    await Promise.all([service.ask(), service.ask()])
    service.later({ minutes: 1 })
    await service.ask()
    assert.equal(service.asked(), 2)
  })

  it('holds through a "don’t know", which is logged and asked again a minute later', async (testContext) => {
    let logged = testContext.mock.method(console, 'error', () => {})
    let service = setUpSlow()
    await service.first(MEMBER)

    service.later({ minutes: 5 })
    await service.ask()
    await service.answer(UNAVAILABLE)
    assert.equal(logged.mock.calls.length, 1)
    assert.doesNotMatch(String(logged.mock.calls[0]?.arguments[0]), /@/)

    service.later({ seconds: 59 })
    assert.deepEqual(await service.ask(), MEMBER)
    assert.equal(service.asked(), 2)

    service.later({ seconds: 1 })
    assert.deepEqual(await service.ask(), MEMBER)
    assert.equal(service.asked(), 3)
    await service.answer({ status: 'unknown-group' })
    assert.deepEqual(await service.ask(), MEMBER, 'nor does an unknown group take its place')
  })

  it('ends after 10 minutes, and the request then waits for the service', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let service = setUpSlow()
    await service.first(MEMBER)
    service.later({ minutes: 9, seconds: 59 })
    assert.deepEqual(await service.ask(), MEMBER)
    await service.answer(UNAVAILABLE)

    service.later({ seconds: 1 })
    let pending = service.ask()
    assert.equal(service.asked(), 3)
    await service.answer(UNAVAILABLE)
    assert.deepEqual(await pending, UNAVAILABLE, 'an old yes never outlives its 10 minutes')
  })

  it('is joined by a request that finds the old one expired, whatever comes back', async () => {
    for (let answer of [NOT_MEMBER, UNAVAILABLE]) {
      let service = setUpSlow()
      await service.first(MEMBER)
      service.later({ minutes: 9, seconds: 59 })
      await service.ask()

      service.later({ seconds: 2 })
      let pending = service.ask()
      assert.equal(service.asked(), 2)
      await service.answer(answer)
      assert.deepEqual(await pending, answer)
    }
  })

  it('is dated by when it was asked, not by when it came', async () => {
    let service = setUpSlow()
    let first = service.ask()
    service.later({ minutes: 2 })
    await service.answer(MEMBER)
    assert.deepEqual(await first, MEMBER)

    service.later({ minutes: 3 })
    assert.deepEqual(await service.ask(), MEMBER)
    assert.equal(service.asked(), 2, 'asked ahead 5 minutes after the question')
    service.later({ minutes: 5 })
    let pending = service.ask()
    await service.answer(NOT_MEMBER)
    assert.deepEqual(await pending, NOT_MEMBER, 'waits 10 minutes after the question')
  })

  it('counts as the newest once asked again, so a full store forgets another', async () => {
    let at = START
    let asked: string[] = []
    let answers = createGroupAnswers(
      async (email) => {
        asked.push(email)
        return MEMBER
      },
      () => at,
    )
    let member = (index: number) => answers.ask(`clen${index}@vednemesicnik.test`, SPOLEK)
    for (let index = 0; index < MAX_KEPT; index += 1) await member(index)
    at = at.add({ minutes: 5 })
    await member(0)
    await answers.idle()
    await member(MAX_KEPT)
    asked = []

    await member(0)
    assert.deepEqual(asked, [], 'the one asked again is kept')
    await member(1)
    assert.deepEqual(asked, ['clen1@vednemesicnik.test'], 'the oldest was forgotten')
  })
})

describe('an answer renewed', () => {
  it('is asked for and waited for while a kept one holds', async () => {
    let service = setUpSlow()
    await service.first(NOT_MEMBER)
    let pending = service.ask({ renew: true })
    assert.equal(service.asked(), 2)
    await service.answer(MEMBER)
    assert.deepEqual(await pending, MEMBER)
    assert.deepEqual(await service.ask(), MEMBER)
  })

  it('stays the kept one when the service does not answer', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let service = setUpSlow()
    await service.first(MEMBER)
    let pending = service.ask({ renew: true })
    await service.answer(UNAVAILABLE)
    assert.deepEqual(await pending, MEMBER)
  })
})
