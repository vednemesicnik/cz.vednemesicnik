import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { isUnreleased } from './release-gate.ts'

describe('isUnreleased', () => {
  it('shows unreleased work in development and in tests', () => {
    assert.equal(isUnreleased({ NODE_ENV: 'development' }), true)
    assert.equal(isUnreleased({ NODE_ENV: 'test' }), true)
  })

  it('hides it in production, and wherever NODE_ENV names nothing it knows', () => {
    for (let mode of ['production', '', 'develop', undefined]) {
      assert.equal(isUnreleased({ NODE_ENV: mode }), false, String(mode))
    }
  })
})
