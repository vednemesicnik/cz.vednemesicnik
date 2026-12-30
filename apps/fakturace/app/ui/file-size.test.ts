import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { formatFileSize } from './file-size.ts'

describe('formatFileSize', () => {
  it('crosses from kB to MB at a megabyte', () => {
    assert.equal(formatFileSize(1024 * 1024), '1 MB')
    assert.match(formatFileSize(1024 * 1024 - 1), /kB$/)
  })

  it('writes the decimal the Czech way', () => {
    assert.equal(formatFileSize(4_400_000), '4,2 MB')
  })

  it('never rounds a file that exists down to nothing', () => {
    assert.equal(formatFileSize(12), '1 kB')
  })
})
