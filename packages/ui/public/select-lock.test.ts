import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { isRefusedByLockedSelect } from './select-lock.ts'

const PLAIN = { ctrlKey: false, metaKey: false }

describe('isRefusedByLockedSelect', () => {
  it('refuses what would open the list or pick an option', () => {
    for (let key of ['ArrowDown', 'ArrowUp', 'Enter', ' ', 'k', 'F', 'F4', 'Home']) {
      assert.equal(isRefusedByLockedSelect({ ...PLAIN, key }), true, key)
    }
  })

  it('lets a person leave, and the browser keep its own keys', () => {
    assert.equal(isRefusedByLockedSelect({ ...PLAIN, key: 'Tab' }), false)
    assert.equal(isRefusedByLockedSelect({ ...PLAIN, key: 'F5' }), false)
    assert.equal(isRefusedByLockedSelect({ ...PLAIN, key: 'r', metaKey: true }), false)
    assert.equal(isRefusedByLockedSelect({ ...PLAIN, ctrlKey: true, key: 'l' }), false)
  })
})
