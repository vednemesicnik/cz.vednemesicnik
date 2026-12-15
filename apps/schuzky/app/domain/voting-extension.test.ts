import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { MESSAGES } from './meeting-form.ts'
import {
  checkExtension,
  extensionLimit,
  lastExtensionDay,
  votingTomorrow,
} from './voting-extension.ts'

describe('checkExtension (14i)', () => {
  let today = Temporal.PlainDate.from('2026-12-08')
  let slots = ['2026-12-01T18:00', '2026-12-15T18:00', '2026-12-10T18:00'].map((start) => ({
    startsAt: Temporal.PlainDateTime.from(start),
  }))

  it('ends before the nearest date still to come, a past one never counting', () => {
    assert.deepEqual(extensionLimit(slots, today), Temporal.PlainDate.from('2026-12-10'))
    assert.deepEqual(lastExtensionDay(slots, today), Temporal.PlainDate.from('2026-12-09'))
    assert.equal(extensionLimit(slots.slice(0, 1), today), null)
    assert.equal(lastExtensionDay(slots.slice(0, 1), today), null)
  })

  it('offers no extension while a date falls on today', () => {
    let tonight = [...slots, { startsAt: Temporal.PlainDateTime.from('2026-12-08T19:00') }]
    assert.deepEqual(extensionLimit(tonight, today), today)
    assert.equal(lastExtensionDay(tonight, today), null)
    assert.deepEqual(checkExtension('2026-12-08', tonight, today), {
      error: MESSAGES.extensionAfterNearest(today),
      ok: false,
    })
  })

  it('takes today up to the day before that date', () => {
    assert.deepEqual(checkExtension('2026-12-08', slots, today), { deadline: today, ok: true })
    assert.deepEqual(checkExtension(' 2026-12-09 ', slots, today), {
      deadline: Temporal.PlainDate.from('2026-12-09'),
      ok: true,
    })
  })

  it('refuses a missing, past or too late day', () => {
    assert.deepEqual(checkExtension('', slots, today), {
      error: MESSAGES.deadlineMissing,
      ok: false,
    })
    assert.deepEqual(checkExtension('2026-12-07', slots, today), {
      error: MESSAGES.deadlinePast,
      ok: false,
    })
    assert.deepEqual(checkExtension('2026-12-10', slots, today), {
      error: MESSAGES.extensionAfterNearest(Temporal.PlainDate.from('2026-12-10')),
      ok: false,
    })
  })
})

describe('whether voting runs tomorrow', () => {
  let today = Temporal.PlainDate.from('2026-12-01')
  let at = (...days: string[]) =>
    days.map((day) => ({ startsAt: Temporal.PlainDateTime.from(`${day}T18:00`) }))

  it('tells a later end, one that can still be moved, and the last possible day', () => {
    let tomorrow = (deadline: string, ...days: string[]) =>
      votingTomorrow({ deadline: Temporal.PlainDate.from(deadline), slots: at(...days) }, today)
    assert.equal(tomorrow('2026-12-02', '2026-12-08'), 'runs')
    assert.equal(tomorrow('2026-12-01', '2026-12-03'), 'extendable')
    assert.equal(tomorrow('2026-12-01', '2026-12-02'), 'over')
    assert.equal(tomorrow('2026-12-01', '2026-12-02', '2026-12-08'), 'over')
  })
})
