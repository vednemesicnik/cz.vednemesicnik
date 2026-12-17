import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { isKey } from './key.server.ts'
import { isRowId, newRowId } from './row-id.server.ts'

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
