import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { admissionDeadline } from './admission-deadline.ts'

function deadlineOf(sentAt: string): string {
  return admissionDeadline(Temporal.Instant.from(sentAt)).toString()
}

describe('admissionDeadline', () => {
  it('is the same day a year later', () => {
    assert.equal(deadlineOf('2026-11-02T17:42:00Z'), '2027-11-02')
  })

  it('counts the day on the association’s clock', () => {
    assert.equal(deadlineOf('2026-11-02T23:30:00Z'), '2027-11-03')
  })

  it('ends on 28 February for an application sent on the 29th', () => {
    assert.equal(deadlineOf('2028-02-29T10:00:00Z'), '2029-02-28')
  })
})
