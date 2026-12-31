import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { checkReason, REASON_MAX_LENGTH } from './act-reason.ts'

describe('the reason of an act', () => {
  it('is kept without the spaces around it', () => {
    assert.deepEqual(checkReason('  Vystavená dvakrát \r\n'), {
      ok: true,
      reason: 'Vystavená dvakrát',
    })
  })

  it('is missing when it says nothing', () => {
    assert.deepEqual(checkReason(' \r\n '), { ok: false, problem: 'missing' })
  })

  it('may be as long as the limit and no longer', () => {
    assert.equal(checkReason('ž'.repeat(REASON_MAX_LENGTH)).ok, true)
    assert.deepEqual(checkReason('ž'.repeat(REASON_MAX_LENGTH + 1)), {
      ok: false,
      problem: 'too-long',
    })
  })
})
