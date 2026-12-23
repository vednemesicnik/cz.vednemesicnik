import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  type ActivityNotice,
  type ActivityStep,
  addressesToMail,
  dropsFrom,
  startsAgain,
  stepInForce,
} from './activity-ladder.ts'

const ASKED_ON = Temporal.PlainDate.from('2027-09-01')
const EVA = 'eva@external.test'
const OTHER = 'eva.jina@external.test'

const onDay = (days: number) => ASKED_ON.add({ days })

function notice(step: ActivityStep, sentOnDay: number | null, email = EVA): ActivityNotice {
  return { email, sentOn: sentOnDay === null ? null : onDay(sentOnDay), step }
}

function stepOn(days: number, notices: ActivityNotice[] = [], emails = [EVA]): ActivityStep {
  return stepInForce({ askedOn: ASKED_ON, emails, notices }, onDay(days))
}

describe('the step in force', () => {
  it('is the question until it is confirmed, however long that takes', () => {
    let round = { askedOn: null, emails: [EVA], notices: [notice('question', null)] }
    assert.equal(stepInForce(round, onDay(120)), 'question')
  })

  it('changes on the days 28, 56, 77 and 84', () => {
    let warned = [notice('final-warning', 77)]
    for (let [days, step] of [
      [0, 'question'],
      [27, 'question'],
      [28, 'first-reminder'],
      [55, 'first-reminder'],
      [56, 'second-reminder'],
      [76, 'second-reminder'],
      [77, 'final-warning'],
      [83, 'final-warning'],
      [84, 'drop'],
      [120, 'drop'],
    ] as const) {
      assert.equal(stepOn(days, warned), step, `day ${days}`)
    }
  })

  it('stays the final warning until one has been confirmed for seven days', () => {
    assert.equal(stepOn(84), 'final-warning')
    assert.equal(stepOn(100, [notice('final-warning', null)]), 'final-warning')
    assert.equal(stepOn(96, [notice('final-warning', 90)]), 'final-warning')
    assert.equal(stepOn(97, [notice('final-warning', 90)]), 'drop')
  })

  it('counts a warning only at an address the person still has', () => {
    let warned = [notice('final-warning', 77)]
    assert.equal(stepOn(84, warned, [OTHER]), 'final-warning')
    assert.equal(stepOn(84, warned, [OTHER, EVA]), 'drop')
    assert.equal(stepOn(84, warned, []), 'final-warning')
  })
})

describe('the final warning at two addresses', () => {
  let warned = [notice('final-warning', 77), notice('final-warning', 80, OTHER)]

  it('counts from the later one while the person has both', () => {
    assert.equal(stepOn(84, warned, [OTHER, EVA]), 'final-warning')
    assert.equal(stepOn(86, warned, [OTHER, EVA]), 'final-warning')
    assert.equal(stepOn(87, warned, [OTHER, EVA]), 'drop')
  })
})

describe('the addresses a step goes to', () => {
  it('are all until one confirms it, then those tried in vain', () => {
    let emails = [EVA, OTHER]
    assert.deepEqual(addressesToMail('question', { emails, notices: [] }), emails)
    let notices = [notice('question', 0), notice('question', null, OTHER)]
    assert.deepEqual(addressesToMail('question', { emails, notices }), [OTHER])
    assert.deepEqual(addressesToMail('first-reminder', { emails, notices }), emails)
  })

  it('are none for an address added after the step was confirmed, all for one that replaced it', () => {
    let notices = [notice('question', 0)]
    assert.deepEqual(addressesToMail('question', { emails: [EVA, OTHER], notices }), [])
    assert.deepEqual(addressesToMail('question', { emails: [OTHER], notices }), [OTHER])
  })
})

describe('the day the warning names', () => {
  let named = (notices: ActivityNotice[], today: number) =>
    dropsFrom({ askedOn: ASKED_ON, emails: [EVA, OTHER], notices }, onDay(today)).toString()

  it('is day 84, or seven days after a late warning', () => {
    assert.equal(named([], 77), onDay(84).toString())
    assert.equal(named([], 90), onDay(97).toString())
  })

  it('is the same at an address that gets it later than the other', () => {
    assert.equal(named([notice('final-warning', 90)], 93), onDay(97).toString())
  })
})

describe('a round still open when the next one begins', () => {
  it('starts again when it was never asked or its ladder was over', () => {
    let march = Temporal.PlainDate.from('2028-03-01')
    assert.equal(startsAgain(null, march), true)
    assert.equal(startsAgain(ASKED_ON, march), true)
    assert.equal(startsAgain(march.subtract({ days: 84 }), march), true)
    assert.equal(startsAgain(march.subtract({ days: 83 }), march), false)
  })
})
