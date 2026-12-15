import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { sharedZoneName } from './time.ts'

function zoneOf(...starts: string[]): string | null {
  return sharedZoneName(starts.map((start) => Temporal.PlainDateTime.from(start)))
}

describe('sharedZoneName (13a, 13k)', () => {
  it('names the zone every date is in, a single date included', () => {
    assert.equal(zoneOf('2026-12-01T18:00'), 'SEČ')
    assert.equal(zoneOf('2026-12-01T18:00', '2027-03-27T18:00'), 'SEČ')
    assert.equal(zoneOf('2027-03-28T18:00', '2027-10-30T18:00'), 'SELČ')
  })

  it('names none when the dates lie on both sides of a clock change', () => {
    assert.equal(zoneOf('2027-03-23T18:00', '2027-03-25T18:00', '2027-03-30T18:00'), null)
    assert.equal(zoneOf('2027-10-30T18:00', '2027-10-31T18:00'), null)
  })
})
