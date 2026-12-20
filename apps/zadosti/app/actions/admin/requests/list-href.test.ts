import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { listHref } from './list-href.ts'

describe('the address of a tab of the requests', () => {
  it('names the state of a decided request, and leaves a waiting one on the list itself', () => {
    assert.equal(listHref('waiting'), '/admin/requests')
    assert.equal(listHref('done'), '/admin/requests?state=done')
    assert.equal(listHref('declined'), '/admin/requests?state=declined')
  })
})
