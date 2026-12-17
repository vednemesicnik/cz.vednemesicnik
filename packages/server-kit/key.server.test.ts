import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { isFormKey, isKey, newKey } from './key.server.ts'
import { isRowId, newRowId } from './row-id.server.ts'

const UUID = '0b7e3c1a-5d2f-4a8e-9c6b-1f2e3d4c5b6a'

describe('the keys an app makes', () => {
  it('makes a 24-character CUID that passes as a key and as a form key', () => {
    let key = newKey()
    assert.equal(key.length, 24)
    assert.ok(isKey(key))
    assert.ok(isFormKey(key))
    assert.notEqual(newKey(), key)
  })

  it('refuses what neither a key nor a form key can be', () => {
    let refused: unknown[] = [
      '',
      'seeded-batch-1',
      UUID,
      UUID.toUpperCase(),
      newKey().slice(1),
      `${newKey()}a`,
      newKey().toUpperCase(),
      null,
      24,
    ]
    for (let value of refused) {
      assert.ok(!isKey(value), String(value))
      assert.ok(!isFormKey(value), String(value))
    }
  })
})

describe('row IDs', () => {
  it('makes a key for a new row, and takes one as a row ID', () => {
    let id = newRowId()
    assert.ok(isKey(id))
    assert.ok(isRowId(id))
    assert.notEqual(newRowId(), id)
  })

  it('takes the shape a CUID migration gives the rows already there', () => {
    assert.ok(isRowId('c0123456789abcdef0123456'))
  })

  it('refuses a counted ID and anything else no row is keyed by', () => {
    for (let value of ['1', '12', 1, '', 'c0123456789ABCDEF0123456', null, undefined]) {
      assert.ok(!isRowId(value), String(value))
    }
  })
})
