import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { listHref } from './list-href.ts'

describe('the address of a tab of a queue', () => {
  it('names the kind, the state of a decided request, and no state for a waiting one', () => {
    assert.equal(listHref({ kind: 'account', state: 'waiting' }), '/requests?kind=account')
    assert.equal(listHref({ kind: 'account', state: 'done' }), '/requests?kind=account&state=done')
    assert.equal(
      listHref({ kind: 'test', state: 'declined' }),
      '/requests?kind=test&state=declined',
    )
  })
  it('names the page from the second one on, and the request the person comes back from', () => {
    let list = { kind: 'account', state: 'done' } as const
    assert.equal(listHref({ ...list, page: 1 }), '/requests?kind=account&state=done')
    assert.equal(
      listHref({ ...list, from: 'abc', page: 2 }),
      '/requests?kind=account&state=done&page=2&from=abc',
    )
  })
})
