import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { checkOutcome } from './outcome-text.ts'

describe('a result or a reason', () => {
  it('is kept without the space around it, and an empty one is none', () => {
    assert.deepEqual(checkOutcome(' Zaplaceno.\r\nNa rok. '), {
      ok: true,
      text: 'Zaplaceno.\nNa rok.',
    })
    assert.deepEqual(checkOutcome(' \r\n '), { ok: true, text: null })
  })

  it('has at most 1000 characters, an emoji as one', () => {
    assert.equal(checkOutcome('🎉'.repeat(1000)).ok, true)
    assert.deepEqual(checkOutcome('a'.repeat(1001)), { ok: false })
  })
})
