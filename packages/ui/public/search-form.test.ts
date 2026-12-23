import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { leaveOutBlank } from './search-form.ts'

describe('leaveOutBlank', () => {
  function sent(query: string): string[] {
    let formData = new FormData()
    formData.set('state', 'former')
    formData.set('q', query)
    leaveOutBlank(formData, 'q')
    return [...formData.keys()]
  }

  it('leaves out a search that is empty or only spaces, and nothing else', () => {
    assert.deepEqual(sent(''), ['state'])
    assert.deepEqual(sent('  '), ['state'])
  })

  it('keeps a search with something in it', () => {
    assert.deepEqual(sent('nov'), ['state', 'q'])
  })
})
