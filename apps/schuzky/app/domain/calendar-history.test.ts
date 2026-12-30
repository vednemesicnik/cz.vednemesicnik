import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { calendarHistory } from './calendar-history.ts'
import { recordedCalendar } from './recorded-calendar.ts'

const TRIAL = { id: 'zkusebni@group.calendar.vednemesicnik.test', name: 'Zkušební kalendář' }
const MEETINGS = { id: 'schuzky@group.calendar.vednemesicnik.test', name: 'Schůzky' }
const NAMESAKE = { id: 'jine-schuzky@group.calendar.vednemesicnik.test', name: 'Schůzky' }

type Calendar = { id: string; name: string }

function change(id: string, former: Calendar | null, picked: Calendar) {
  return {
    id,
    newValue: recordedCalendar(picked),
    oldValue: former === null ? null : recordedCalendar(former),
  }
}

describe('calendarHistory', () => {
  it('shows each calendar by its name while no other has it', () => {
    let history = calendarHistory(
      [change('second', TRIAL, MEETINGS), change('first', null, TRIAL)],
      MEETINGS,
    )

    assert.deepEqual(history.get('second'), {
      former: { ...TRIAL, hasNamesake: false },
      laterName: null,
      picked: { ...MEETINGS, hasNamesake: false },
    })
    assert.equal(history.get('first')?.former, null)
  })

  it('tells two of one name apart in every row of theirs, also where one had another name', () => {
    let renamed = { ...NAMESAKE, name: 'Porady' }
    let history = calendarHistory(
      [
        change('third', MEETINGS, NAMESAKE),
        change('second', renamed, MEETINGS),
        change('first', TRIAL, renamed),
      ],
      NAMESAKE,
    )

    assert.equal(history.get('third')?.former?.hasNamesake, true)
    assert.equal(history.get('third')?.picked.hasNamesake, true)
    assert.equal(history.get('first')?.picked.hasNamesake, true)
    assert.equal(history.get('first')?.former?.hasNamesake, false)
  })

  it('knows what a calendar was called later, from the next change or from Settings', () => {
    let later = { ...TRIAL, name: 'Zkouška' }
    let now = { ...MEETINGS, name: 'Schůzky spolku' }
    let history = calendarHistory(
      [change('second', later, MEETINGS), change('first', null, TRIAL)],
      now,
    )

    assert.equal(history.get('first')?.laterName, 'Zkouška')
    assert.equal(history.get('second')?.laterName, 'Schůzky spolku')
  })
})
