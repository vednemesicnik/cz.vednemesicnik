import * as assert from '../assert.ts'
import { describe, it } from 'remix/test'

import { type ExactTimes, intervalMinutesOf, latestTime, nextTime } from './job-schedule.ts'

const AT_THREE = { hour: 3, minute: 0 }
const EVERY_HOUR = { minute: 0 }

const at = (text: string) => Temporal.Instant.from(text)

describe('the exact times of a job', () => {
  it('takes the day and the clock from Prague', () => {
    // 2:59 and 3:00 in Prague in winter.
    assert.deepEqual(latestTime(AT_THREE, at('2026-12-14T01:59:00Z')), at('2026-12-13T02:00:00Z'))
    assert.deepEqual(latestTime(AT_THREE, at('2026-12-14T02:00:00Z')), at('2026-12-14T02:00:00Z'))
    assert.deepEqual(nextTime(AT_THREE, at('2026-12-14T01:59:00Z')), at('2026-12-14T02:00:00Z'))
    assert.deepEqual(nextTime(AT_THREE, at('2026-12-14T02:00:00Z')), at('2026-12-15T02:00:00Z'))
  })

  it('stays at three over both changes of the clock', () => {
    assert.deepEqual(nextTime(AT_THREE, at('2027-03-27T12:00:00Z')), at('2027-03-28T01:00:00Z'))
    assert.deepEqual(nextTime(AT_THREE, at('2026-10-24T12:00:00Z')), at('2026-10-25T02:00:00Z'))
  })

  it('runs a time the spring change skips once, after the gap', () => {
    let atHalfPastTwo = { hour: 2, minute: 30 }
    let moved = at('2027-03-28T01:30:00Z')
    assert.deepEqual(nextTime(atHalfPastTwo, at('2027-03-27T12:00:00Z')), moved)
    assert.deepEqual(latestTime(atHalfPastTwo, at('2027-03-28T02:00:00Z')), moved)
    assert.deepEqual(nextTime(atHalfPastTwo, moved), at('2027-03-29T00:30:00Z'))
  })

  it('counts every hour, both hours of the autumn night included', () => {
    assert.deepEqual(latestTime(EVERY_HOUR, at('2026-12-14T09:41:12Z')), at('2026-12-14T09:00:00Z'))
    assert.deepEqual(nextTime(EVERY_HOUR, at('2026-12-14T09:00:00Z')), at('2026-12-14T10:00:00Z'))
    assert.deepEqual(latestTime(EVERY_HOUR, at('2026-10-25T00:20:00Z')), at('2026-10-25T00:00:00Z'))
    assert.deepEqual(nextTime(EVERY_HOUR, at('2026-10-25T00:20:00Z')), at('2026-10-25T01:00:00Z'))
    assert.deepEqual(
      latestTime({ minute: 30 }, at('2026-12-14T09:10:00Z')),
      at('2026-12-14T08:30:00Z'),
    )
  })
})

const EVERY_THREE_HOURS: ExactTimes = { every: 3, unit: 'hour' }
const EVERY_SIX_HOURS: ExactTimes = { every: 6, unit: 'hour' }
const EVERY_HALF_HOUR: ExactTimes = { every: 30, unit: 'minute' }
const AT_TEN_AND_FORTY: ExactTimes = { every: 30, offset: 10, unit: 'minute' }

describe('the times of a job every few hours or minutes', () => {
  it('counts them from midnight in Prague', () => {
    // 11:59 and 12:00 in Prague in winter.
    assert.deepEqual(
      latestTime(EVERY_THREE_HOURS, at('2026-12-14T10:59:00Z')),
      at('2026-12-14T08:00:00Z'),
    )
    assert.deepEqual(
      latestTime(EVERY_THREE_HOURS, at('2026-12-14T11:00:00Z')),
      at('2026-12-14T11:00:00Z'),
    )
    assert.deepEqual(
      nextTime(EVERY_THREE_HOURS, at('2026-12-14T10:59:00Z')),
      at('2026-12-14T11:00:00Z'),
    )
    // 21:10: the next one is midnight.
    assert.deepEqual(
      nextTime(EVERY_THREE_HOURS, at('2026-12-14T20:10:00Z')),
      at('2026-12-14T23:00:00Z'),
    )
    assert.deepEqual(
      nextTime(EVERY_SIX_HOURS, at('2026-12-14T11:00:00Z')),
      at('2026-12-14T17:00:00Z'),
    )
    assert.deepEqual(
      latestTime(EVERY_HALF_HOUR, at('2026-12-14T11:44:59Z')),
      at('2026-12-14T11:30:00Z'),
    )
    assert.deepEqual(
      nextTime(EVERY_HALF_HOUR, at('2026-12-14T11:44:59Z')),
      at('2026-12-14T12:00:00Z'),
    )
  })

  it('keeps hours to the clock over both changes of it', () => {
    // From midnight to 3:00 is two hours in spring and four in autumn.
    assert.deepEqual(
      nextTime(EVERY_THREE_HOURS, at('2027-03-27T23:00:00Z')),
      at('2027-03-28T01:00:00Z'),
    )
    assert.deepEqual(
      latestTime(EVERY_THREE_HOURS, at('2027-03-28T01:00:00Z')),
      at('2027-03-28T01:00:00Z'),
    )
    assert.deepEqual(
      nextTime(EVERY_THREE_HOURS, at('2026-10-24T22:00:00Z')),
      at('2026-10-25T02:00:00Z'),
    )
    // The second 2:30 of the autumn night still belongs to midnight.
    assert.deepEqual(
      latestTime(EVERY_THREE_HOURS, at('2026-10-25T01:30:00Z')),
      at('2026-10-24T22:00:00Z'),
    )
  })

  it('counts minutes through the hour the autumn repeats and past the one the spring skips', () => {
    // 2:30 comes twice, an hour apart, and so does 2:00.
    assert.deepEqual(
      nextTime(EVERY_HALF_HOUR, at('2026-10-25T00:30:00Z')),
      at('2026-10-25T01:00:00Z'),
    )
    assert.deepEqual(
      latestTime(EVERY_HALF_HOUR, at('2026-10-25T01:40:00Z')),
      at('2026-10-25T01:30:00Z'),
    )
    // 1:30 is followed by 3:00.
    assert.deepEqual(
      nextTime(EVERY_HALF_HOUR, at('2027-03-28T00:30:00Z')),
      at('2027-03-28T01:00:00Z'),
    )
  })

  it('counts minutes from their offset, over midnight and both changes of the clock', () => {
    assert.deepEqual(
      latestTime(AT_TEN_AND_FORTY, at('2026-12-14T11:09:59Z')),
      at('2026-12-14T10:40:00Z'),
    )
    assert.deepEqual(
      latestTime(AT_TEN_AND_FORTY, at('2026-12-14T11:10:00Z')),
      at('2026-12-14T11:10:00Z'),
    )
    assert.deepEqual(
      nextTime(AT_TEN_AND_FORTY, at('2026-12-14T11:10:00Z')),
      at('2026-12-14T11:40:00Z'),
    )
    // 0:05 in Prague: the last one was at 23:40.
    assert.deepEqual(
      latestTime(AT_TEN_AND_FORTY, at('2026-12-13T23:05:00Z')),
      at('2026-12-13T22:40:00Z'),
    )
    // 1:40 is followed by 3:10 in spring; in autumn 2:40 by the second 2:10.
    assert.deepEqual(
      nextTime(AT_TEN_AND_FORTY, at('2027-03-28T00:40:00Z')),
      at('2027-03-28T01:10:00Z'),
    )
    assert.deepEqual(
      nextTime(AT_TEN_AND_FORTY, at('2026-10-25T00:40:00Z')),
      at('2026-10-25T01:10:00Z'),
    )
  })

  it('records how far apart the times are', () => {
    assert.equal(intervalMinutesOf(EVERY_THREE_HOURS), 180)
    assert.equal(intervalMinutesOf(AT_TEN_AND_FORTY), 30)
    assert.equal(intervalMinutesOf(EVERY_HALF_HOUR), 30)
    assert.equal(intervalMinutesOf(EVERY_HOUR), 60)
    assert.equal(intervalMinutesOf(AT_THREE), 1440)
  })
})
