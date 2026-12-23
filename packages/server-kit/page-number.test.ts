import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { pageNumberOf } from './page-number.ts'

describe('pageNumberOf', () => {
  it('reads a whole number from 1, and none as the first page', () => {
    assert.equal(pageNumberOf(null), 1)
    assert.equal(pageNumberOf('1'), 1)
    assert.equal(pageNumberOf('27'), 27)
  })

  it('takes nothing else for a page', () => {
    for (let value of ['', '0', '-1', '1.5', '01', ' 2', '2a', 'last', '1000000']) {
      assert.equal(pageNumberOf(value), null)
    }
  })
})
