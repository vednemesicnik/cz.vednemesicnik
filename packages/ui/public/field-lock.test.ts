import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { fieldLock } from './field-lock.ts'

describe('fieldLock', () => {
  it('names no attribute of a field that is not locked', () => {
    assert.deepEqual(Object.keys(fieldLock(undefined, undefined)), [])
    assert.deepEqual(Object.keys(fieldLock(false, undefined)), [])
  })

  it('locks a field, whatever its own `readOnly`', () => {
    assert.deepEqual(fieldLock(true, undefined), { 'data-locked': '', readOnly: true })
    assert.deepEqual(fieldLock(true, false), { 'data-locked': '', readOnly: true })
  })

  it('keeps a field’s own `readOnly` without the locked look', () => {
    assert.deepEqual(fieldLock(false, true), { readOnly: true })
    assert.deepEqual(fieldLock(undefined, false), { readOnly: false })
  })
})
