import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { fileSize, tooLargeFileText } from './file-size.ts'

const MEGABYTE = 1024 * 1024

describe('fileSize', () => {
  it('says megabytes to a tenth, never none', () => {
    assert.equal(fileSize(3.2 * MEGABYTE), '3,2\u00a0MB')
    assert.equal(fileSize(12), '0,1\u00a0MB')
  })
})

describe('tooLargeFileText', () => {
  it('rounds a size just over the limit up', () => {
    assert.equal(
      tooLargeFileText(8 * MEGABYTE + 1, 8 * MEGABYTE),
      'Soubor má 8,1\u00a0MB. Nahrajte prosím menší, nejvýš 8\u00a0MB.',
    )
  })
})
