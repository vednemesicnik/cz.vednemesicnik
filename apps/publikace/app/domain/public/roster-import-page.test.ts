import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { formatSheetSize } from './roster-import-page.ts'

describe('the size of a chosen sheet', () => {
  it('is whole kilobytes, rounded up', () => {
    assert.equal(formatSheetSize(12), '1 kB')
    assert.equal(formatSheetSize(42 * 1024), '42 kB')
  })

  it('is megabytes with a decimal comma from one megabyte up', () => {
    assert.equal(formatSheetSize(1024 * 1024), '1,0 MB')
    assert.equal(formatSheetSize(1.13 * 1024 * 1024), '1,2 MB')
  })
})
