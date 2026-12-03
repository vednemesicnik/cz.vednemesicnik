import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { endsOwnWait } from './own-wait.ts'

describe('endsOwnWait', () => {
  let form = {}

  it("keeps the wait through the form's own submission", () => {
    assert.equal(endsOwnWait({ element: form, frameTarget: undefined }, form), false)
  })

  it('ends it for a link, a step in the history and another form', () => {
    assert.equal(endsOwnWait({ element: {}, frameTarget: undefined }, form), true)
    assert.equal(endsOwnWait({ element: null, frameTarget: undefined }, form), true)
  })

  it('ends it for any change while the form is not yet known', () => {
    assert.equal(endsOwnWait({ element: null, frameTarget: undefined }, null), true)
  })

  it('keeps it through a change inside a named frame', () => {
    assert.equal(endsOwnWait({ element: {}, frameTarget: 'preview' }, form), false)
  })
})
