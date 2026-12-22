import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { now } from '../../../domain/time.ts'
import { settleAttempt } from './settle-attempt.ts'
import type { WaitingEnrolment } from './waiting-enrolment.ts'

describe('settling an attempt', () => {
  it('names a whole minute from which the attempt can no longer land', async () => {
    let attemptedAt = now().subtract({ minutes: 1 }).round({ smallestUnit: 'minute' })
    for (let seconds of [0, 1, 59]) {
      let sentAt = attemptedAt.add({ seconds })
      let landsUntil = await settleAttempt(
        { clearAttempt: () => Promise.reject(new Error('It may still land')) },
        { enrolment: { attemptedAt: sentAt }, id: 'enrolment' } as WaitingEnrolment,
      )
      let expected = attemptedAt.add({ minutes: seconds === 0 ? 6 : 7 })
      assert.equal(landsUntil?.toString(), expected.toString())
    }
  })
})
