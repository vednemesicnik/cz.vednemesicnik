import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { SharedCalendar } from '../calendar/shared-calendars.server.ts'
import { calendarNotice, calendarOptions, isWritable } from './association-calendar.ts'

const ACCOUNT = 'schuzky.app@vednemesicnik.test'

function calendar(id: string, change: Partial<SharedCalendar> = {}): SharedCalendar {
  return { canWrite: true, description: null, hasMeet: true, id, name: id, ...change }
}

describe('calendarOptions', () => {
  it('offers what the app may write into, without the calendar picked already', () => {
    let calendars = [calendar('spolek'), calendar('akce'), calendar('cteni', { canWrite: false })]
    let ids = (picked: { id: string; name: string } | null) =>
      calendarOptions(calendars, picked).map(({ id }) => id)
    assert.deepEqual(ids(null), ['spolek', 'akce'])
    assert.deepEqual(ids({ id: 'spolek', name: 'spolek' }), ['akce'])
  })

  it('tells calendars of one name apart by their ids, the picked one among them', () => {
    let calendars = [
      calendar('a', { name: 'Schůzky spolku' }),
      calendar('b', { name: 'Schůzky spolku' }),
      calendar('c', { name: 'Akce spolku' }),
    ]
    let needing = (picked: { id: string; name: string } | null) =>
      calendarOptions(calendars, picked)
        .filter(({ needsId }) => needsId)
        .map(({ id }) => id)
    assert.deepEqual(needing(null), ['a', 'b'])
    assert.deepEqual(needing({ id: 'a', name: 'Schůzky spolku' }), ['b'])
    assert.deepEqual(needing({ id: 'x', name: 'Akce spolku' }), ['a', 'b', 'c'])
  })
})

describe('calendarNotice', () => {
  let picked = { id: 'spolek', name: 'Schůzky spolku' }
  let textOf = (calendars: SharedCalendar[]) => {
    let notice = calendarNotice(calendars, picked, ACCOUNT)
    return notice && { ...notice, text: notice.text.replaceAll(' ', ' ') }
  }

  it('says nothing of a calendar that works', () => {
    assert.equal(textOf([calendar('spolek')]), null)
  })

  it('names the right that is missing before a missing Meet', () => {
    let notice = textOf([calendar('spolek', { canWrite: false, hasMeet: false, name: 'Nový' })])
    assert.equal(notice?.tone, 'error')
    assert.match(
      notice?.text ?? '',
      /kalendáře „Nový“ .*„Provádět změny a zobrazit všechny podrobnosti událostí“/,
    )
  })

  it('warns of a calendar without Meet, where only a part does not work', () => {
    let notice = textOf([calendar('spolek', { hasMeet: false })])
    assert.equal(notice?.tone, 'warning')
    assert.match(notice?.text ?? '', /Google Meet/)
  })

  it('names the calendar it no longer sees by its last name, and the account to share it with', () => {
    let notice = textOf([calendar('akce')])
    assert.equal(notice?.tone, 'error')
    assert.match(notice?.text ?? '', /„Schůzky spolku“ s účtem schuzky\.app@vednemesicnik\.test/)
  })
})

describe('isWritable', () => {
  it('holds only for a calendar the app sees and may change', () => {
    let calendars = [calendar('spolek'), calendar('cteni', { canWrite: false })]
    assert.deepEqual(
      ['spolek', 'cteni', 'jiny'].map((id) => isWritable(calendars, id)),
      [true, false, false],
    )
  })
})
