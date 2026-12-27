import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  cardDeadlineText,
  deadlineText,
  isLate,
  shortDeadlineText,
  weekdayDeadlineText,
} from './deadline.ts'

const DUE = Temporal.PlainDate.from('2026-12-10')

describe('isLate', () => {
  it('counts the deadline itself as on time', () => {
    assert.equal(isLate(DUE, 'started', DUE), false)
    assert.equal(isLate(DUE, 'started', DUE.add({ days: 1 })), true)
    assert.equal(isLate(null, 'started', DUE), false)
  })

  it('never calls a finished or a cancelled task late', () => {
    let today = DUE.add({ days: 30 })
    assert.equal(isLate(DUE, 'done', today), false)
    assert.equal(isLate(DUE, 'cancelled', today), false)
    assert.equal(isLate(DUE, 'backlog', today), true)
  })
})

describe('the words of a deadline', () => {
  it('names the day in full, and short on a phone', () => {
    assert.equal(deadlineText(DUE), 'do 10. prosince 2026')
    assert.equal(shortDeadlineText(DUE, DUE), 'do čt 10. 12.')
    assert.equal(cardDeadlineText(DUE, DUE), 'do 10. 12.')
    assert.equal(weekdayDeadlineText(DUE, DUE), 'do čtvrtka 10. prosince')
  })

  it('adds the year to the forms of a list only for another year', () => {
    assert.equal(shortDeadlineText(Temporal.PlainDate.from('2027-01-10'), DUE), 'do ne 10. 1. 2027')
    assert.equal(cardDeadlineText(Temporal.PlainDate.from('2027-01-10'), DUE), 'do 10. 1. 2027')
    assert.equal(
      weekdayDeadlineText(Temporal.PlainDate.from('2027-01-20'), DUE),
      'do středy 20. ledna 2027',
    )
  })
})
