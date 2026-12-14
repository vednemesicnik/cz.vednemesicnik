import * as assert from '../assert.ts'
import { describe, it } from 'remix/test'

import { latestTime, nextTime } from './job-schedule.ts'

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
