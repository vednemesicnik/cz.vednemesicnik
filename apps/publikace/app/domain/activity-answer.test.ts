import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  ACTIVITY_ANSWERS,
  type ActivityAnswer,
  type ActivityOutcome,
  type ActivityRound,
  type AnswerStanding,
  lastDayOf,
  outsideSince,
  standingOf,
} from './activity-answer.ts'

function date(value: string): Temporal.PlainDate {
  return Temporal.PlainDate.from(value)
}

const ASKED_ON = date('2027-09-01')
/* 84 days after the question, at nine in Prague. */
const DROPPED_AT = Temporal.Instant.from('2027-11-24T08:00:00Z')

const IN_NEWSROOM = { isInNewsroom: true, leftOn: null }
const whoLeftOn = (leftOn: string | null) => ({
  isInNewsroom: false,
  leftOn: leftOn === null ? null : date(leftOn),
})

function round(outcome: ActivityOutcome | null, rest: Partial<ActivityRound> = {}): ActivityRound {
  let isAfterDrop = outcome === 'dropped' || outcome === 'returned'
  return {
    askedOn: ASKED_ON,
    dropNoticeOn: isAfterDrop ? date('2027-11-24') : null,
    endedAt:
      outcome === null
        ? null
        : isAfterDrop
          ? DROPPED_AT
          : Temporal.Instant.from('2027-09-10T08:00:00Z'),
    outcome,
    ...rest,
  }
}

function standings(
  person: { isInNewsroom: boolean; leftOn: Temporal.PlainDate | null },
  asked: ActivityRound,
  today: string,
): Record<ActivityAnswer, AnswerStanding> {
  return Object.fromEntries(
    ACTIVITY_ANSWERS.map((answer) => [
      answer,
      standingOf(answer, { person, round: asked, today: date(today) }),
    ]),
  ) as Record<ActivityAnswer, AnswerStanding>
}

describe('what a link of the activity question can still do', () => {
  it('takes either answer while the round runs, however long the drop is late', () => {
    for (let today of ['2027-09-01', '2028-01-31']) {
      assert.deepEqual(standings(IN_NEWSROOM, round(null), today), {
        leave: 'waiting',
        return: 'closed',
        stay: 'waiting',
      })
    }
    let unconfirmed = round(null, { askedOn: null })
    assert.equal(standings(IN_NEWSROOM, unconfirmed, '2027-09-01').stay, 'waiting')
  })

  it('lets somebody who confirmed or sent something still leave, for 84 days from the question', () => {
    assert.deepEqual(standings(IN_NEWSROOM, round('confirmed'), '2027-11-24'), {
      leave: 'waiting',
      return: 'closed',
      stay: 'done',
    })
    assert.deepEqual(standings(IN_NEWSROOM, round('active'), '2027-11-24'), {
      leave: 'waiting',
      return: 'closed',
      stay: 'waiting',
    })
    for (let outcome of ['active', 'confirmed'] as const) {
      assert.deepEqual(standings(IN_NEWSROOM, round(outcome), '2027-11-25'), {
        leave: 'expired',
        return: 'closed',
        stay: 'expired',
      })
    }
  })

  it('changes nothing after a leaving, whoever made it and even once the person came back', () => {
    let left = { leave: 'done', return: 'closed', stay: 'closed' }
    assert.deepEqual(standings(whoLeftOn('2027-09-10'), round('left'), '2027-09-10'), left)
    /* An editor marked them as outside, and the round does not know yet. */
    assert.deepEqual(standings(whoLeftOn('2027-09-10'), round(null), '2027-09-10'), left)
    assert.deepEqual(standings(IN_NEWSROOM, round('left'), '2027-09-11'), {
      leave: 'closed',
      return: 'closed',
      stay: 'done',
    })
  })

  it('takes a return for 30 days from the notice of the drop, and nothing else after it', () => {
    let dropped = whoLeftOn('2027-11-23')
    for (let today of ['2027-11-24', '2027-12-24']) {
      assert.deepEqual(standings(dropped, round('dropped'), today), {
        leave: 'done',
        return: 'waiting',
        stay: 'closed',
      })
    }
    assert.equal(standings(dropped, round('dropped'), '2027-12-25').return, 'expired')
    let late = round('dropped', { dropNoticeOn: date('2027-11-26') })
    assert.equal(standings(dropped, late, '2027-12-26').return, 'waiting')
    let unconfirmed = round('dropped', { dropNoticeOn: null })
    assert.equal(standings(dropped, unconfirmed, '2027-12-24').return, 'waiting')
    assert.equal(standings(dropped, unconfirmed, '2027-12-25').return, 'expired')
  })

  it('says done to what already holds, also long after the link’s last day', () => {
    for (let outcome of ['active', 'confirmed', 'dropped', 'left'] as const) {
      assert.equal(standings(whoLeftOn('2027-09-10'), round(outcome), '2028-06-01').leave, 'done')
    }
    for (let outcome of ['dropped', 'returned'] as const) {
      assert.equal(standings(IN_NEWSROOM, round(outcome), '2028-06-01').return, 'done')
    }
    /* The page of an expired one tells only whoever has not answered to write. */
    assert.equal(standings(IN_NEWSROOM, round('confirmed'), '2028-06-01').stay, 'expired')
  })

  it('takes a return only while the drop is the last change of the person’s state', () => {
    assert.equal(standings(IN_NEWSROOM, round('dropped'), '2027-12-01').return, 'done')
    assert.equal(standings(IN_NEWSROOM, round('returned'), '2027-12-01').return, 'done')
    for (let leftOn of ['2027-11-24', '2027-12-01', null]) {
      for (let outcome of ['dropped', 'returned'] as const) {
        assert.equal(standings(whoLeftOn(leftOn), round(outcome), '2027-12-01').return, 'closed')
      }
    }
  })
})

describe('since when somebody is outside the newsroom', () => {
  it('is the day of the drop, though the roster keeps the one before it', () => {
    assert.deepEqual(outsideSince(date('2027-11-23'), [DROPPED_AT]), date('2027-11-24'))
  })

  it('is the day of leaving where no drop is the last change, or not known', () => {
    assert.deepEqual(outsideSince(date('2027-12-02'), [DROPPED_AT]), date('2027-12-02'))
    assert.deepEqual(outsideSince(date('2027-12-02'), []), date('2027-12-02'))
    assert.equal(outsideSince(null, [DROPPED_AT]), null)
  })
})

describe('the last day of a link', () => {
  it('is known once the round ended', () => {
    assert.equal(lastDayOf('leave', round(null)), null)
    assert.deepEqual(lastDayOf('leave', round('confirmed')), date('2027-11-24'))
    assert.deepEqual(lastDayOf('stay', round('active', { askedOn: null })), date('2027-12-03'))
    assert.deepEqual(lastDayOf('return', round('dropped')), date('2027-12-24'))
    let late = round('left', { endedAt: Temporal.Instant.from('2027-12-02T23:30:00Z') })
    assert.deepEqual(lastDayOf('leave', late), date('2027-12-03'))
  })
})
