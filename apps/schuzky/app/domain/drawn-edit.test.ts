import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  DRAWN_VALUE_FIELDS,
  drawnValueFields,
  drawnValuesOf,
  readDrawnValues,
  redrawnValues,
} from './drawn-edit.ts'

const FIRST = { startsAt: Temporal.PlainDateTime.from('2026-12-08T18:00') }
const SECOND = { startsAt: Temporal.PlainDateTime.from('2026-12-15T18:30') }

const MEETING = {
  areVotesVisible: false,
  deadline: Temporal.PlainDate.from('2026-12-07'),
  description: 'Uzávěrka.\nRozpočet.',
  durationMinutes: 45,
  place: '',
  slots: [FIRST, SECOND],
  title: 'Redakční rada',
}

describe('the values a form was drawn with', () => {
  it('come back from its hidden fields as they were', () => {
    let data = new FormData()
    for (let { name, value } of drawnValueFields(drawnValuesOf(MEETING))) data.append(name, value)
    assert.deepEqual(readDrawnValues(data), drawnValuesOf(MEETING))
  })

  it('are not known from a field that is missing or holds something else', () => {
    let unknown = {
      areVotesVisible: undefined,
      deadline: undefined,
      durationMinutes: undefined,
      starts: [],
      texts: {},
    }
    assert.deepEqual(readDrawnValues(new FormData()), unknown)
    let data = new FormData()
    data.append(DRAWN_VALUE_FIELDS.deadline, '2026-02-30')
    data.append(DRAWN_VALUE_FIELDS.duration, 'x')
    data.append(DRAWN_VALUE_FIELDS.visible, 'x')
    for (let start of ['', '2026-12-08', '2026-02-30T18:00']) {
      data.append(DRAWN_VALUE_FIELDS.start, start)
    }
    assert.deepEqual(readDrawnValues(data), unknown)
  })

  it('stay the first ones when the form is drawn again, with the dates added since', () => {
    let drawn = drawnValuesOf({ ...MEETING, slots: [FIRST] })
    let now = { ...MEETING, areVotesVisible: true, durationMinutes: 60, title: 'Porada' }
    let kept = { isLengthReset: false, isVisibilityReset: false, rowStarts: [] }
    assert.deepEqual(redrawnValues(drawn, now, kept), drawnValuesOf(MEETING))
    let reset = { isLengthReset: true, isVisibilityReset: true, rowStarts: [] }
    assert.deepEqual(
      redrawnValues(drawn, now, reset),
      drawnValuesOf({ ...MEETING, areVotesVisible: true, durationMinutes: 60 }),
    )
  })

  it('keep a date the meeting has no more only while it stands in a row', () => {
    let drawn = drawnValuesOf(MEETING)
    let now = { ...MEETING, slots: [SECOND] }
    let starts = (rowStarts: Temporal.PlainDateTime[]) =>
      redrawnValues(drawn, now, { isLengthReset: false, isVisibilityReset: false, rowStarts })
        .starts
    assert.deepEqual(starts([FIRST.startsAt]).map(String), [
      String(SECOND.startsAt),
      String(FIRST.startsAt),
    ])
    assert.deepEqual(starts([]).map(String), [String(SECOND.startsAt)])
  })
})
