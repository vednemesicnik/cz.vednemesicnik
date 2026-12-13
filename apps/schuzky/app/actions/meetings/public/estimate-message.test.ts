import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { DateAvailability } from '../../../domain/public/date-availability.ts'
import {
  CALENDAR_SILENT,
  FAILED_MESSAGE,
  shownCounts,
} from '../../../domain/public/estimate-words.ts'
import type { DateEstimate } from './date-estimates.ts'
import { estimateMessage } from './estimate-message.ts'

const DATE = { day: '2026-12-20', time: '18:00' }

function said(free: number, busy: string[], unknown: number): DateAvailability {
  return { ...DATE, busy, free, unknown }
}

function known(availability: DateAvailability | null, isSilent = false): DateEstimate {
  return { isSilent, said: availability, status: 'known' }
}

const MIXED = known(said(4, ['a@vednemesicnik.test', 'b@vednemesicnik.test'], 3))

describe('shownCounts', () => {
  it('leaves a zero out, but says that nobody is free when somebody is busy', () => {
    let shown = (...counts: Parameters<typeof said>) =>
      shownCounts(said(...counts)).map(({ count, tone }) => `${count} ${tone}`)
    assert.deepEqual(shown(6, [], 0), ['6 free'])
    assert.deepEqual(shown(0, [], 9), ['9 unknown'])
    assert.deepEqual(shown(0, ['a@vednemesicnik.test'], 0), ['0 free', '1 busy'])
  })
})

describe('estimateMessage', () => {
  it('reads one date out by its counts', () => {
    assert.equal(
      estimateMessage([{ estimate: MIXED, name: '2. termín' }]),
      '2. termín: 4 volno, 2 obsazeno, 3 nevíme.',
    )
  })

  it('counts several dates instead of reading them out', () => {
    let changed = ['1. termín', '2. termín'].map((name) => ({ estimate: MIXED, name }))
    assert.match(estimateMessage(changed), /u\s2 termínů\.$/)
  })

  it('adds that a calendar did not answer', () => {
    let estimate = known(said(0, [], 3), true)
    assert.equal(
      estimateMessage([{ estimate, name: 'Nový termín 1' }]),
      `Nový termín 1: 3 nevíme. ${CALENDAR_SILENT}`,
    )
  })

  it('says once that no number came', () => {
    let changed = ['1. termín', '2. termín'].map((name) => ({
      estimate: { status: 'failed' as const },
      name,
    }))
    assert.equal(estimateMessage(changed), FAILED_MESSAGE)
  })

  it('is empty when nothing is to be said', () => {
    assert.equal(estimateMessage([]), '')
    assert.equal(estimateMessage([{ estimate: known(null), name: '1. termín' }]), '')
  })
})
