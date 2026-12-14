import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { logLine } from './log-line.ts'

describe('logLine', () => {
  it('is one line of at most 200 characters', () => {
    assert.equal(logLine('a\nb\u2028c\u0085d'), 'a b c d')
    assert.equal(logLine('x'.repeat(300)).length, 200)
  })
})
