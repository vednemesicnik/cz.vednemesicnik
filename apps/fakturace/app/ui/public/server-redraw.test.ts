import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { watchRedraw } from './server-redraw.ts'

describe('a watch on the server’s drawing', () => {
  it('stays quiet while the island only renders itself again', () => {
    let rows = [{ key: 'row-0' }]
    let isRedrawn = watchRedraw(rows)

    assert.equal(isRedrawn(rows), false)
    assert.equal(isRedrawn(rows), false)
  })

  it('answers once for each new drawing, even one that carries the same values', () => {
    let isRedrawn = watchRedraw([{ key: 'row-0' }])
    let again = [{ key: 'row-0' }]

    assert.equal(isRedrawn(again), true)
    assert.equal(isRedrawn(again), false)
  })
})
