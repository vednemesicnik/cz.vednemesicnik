import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { unknownGroupsOf } from './unknown-groups-of.ts'

describe('unknownGroupsOf', () => {
  it('reads the addresses, and none from a body of another shape', () => {
    let group = 'vybor@vednemesicnik.test'
    assert.deepEqual(unknownGroupsOf({ unknownGroups: [group] }), [group])
    for (let body of [null, 'text', {}, { unknownGroups: group }]) {
      assert.deepEqual(unknownGroupsOf(body), [])
    }
  })
})
