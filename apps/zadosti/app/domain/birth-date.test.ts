import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { readBirthDate, shownBirthDate } from './birth-date.ts'

const TODAY = Temporal.PlainDate.from('2026-12-21')

function read(typed: string) {
  let reading = readBirthDate(typed, TODAY)
  return reading.ok ? reading.date.toString() : reading.problem
}

describe('a donor’s date of birth', () => {
  it('reads a date in digits, with the month as a word, and as a browser fills it in', () => {
    for (let typed of ['14. 5. 1990', '14.5.1990', ' 14. 05. 1990 ', '14. května 1990']) {
      assert.equal(read(typed), '1990-05-14', typed)
    }
    assert.equal(read('1990-05-14'), '1990-05-14')
  })

  it('tells a day that is not there, a year that cannot be and what is no date', () => {
    assert.equal(read('31. 2. 1990'), 'calendar')
    assert.equal(read('14. 13. 1990'), 'calendar')
    assert.equal(read('22. 12. 2026'), 'year')
    assert.equal(read('14. 5. 1890'), 'year')
    for (let typed of ['', '1990', '14. 5. 90', '14/5/1990', '14. máje 1990']) {
      assert.equal(read(typed), 'format', typed)
    }
  })

  it('shows a stored date as people write it', () => {
    assert.equal(shownBirthDate('1990-05-14'), '14. 5. 1990')
  })
})
