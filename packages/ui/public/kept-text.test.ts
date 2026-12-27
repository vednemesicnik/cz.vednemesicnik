import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { keptLength, keptText } from './kept-text.ts'

describe('a text as an app keeps it', () => {
  it('has no space around it and one character for a line end', () => {
    assert.equal(keptText('  První\r\ndruhá \r\n'), 'První\ndruhá')
    assert.equal(keptLength('  První\r\ndruhá \r\n'), 11)
  })

  it('counts an accent typed apart and an emoji as one character', () => {
    assert.equal(keptLength('c\u030c'), 1)
    assert.equal(keptLength('🎉'), 1)
    assert.equal(keptLength('   '), 0)
  })
})
