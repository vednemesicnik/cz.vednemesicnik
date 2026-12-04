import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { failureOf } from './page-change-failures.ts'

const ORIGIN = 'https://publikace.vednemesicnik.test'

describe('failureOf', () => {
  let fromUrl = `${ORIGIN}/issues/VDM_2003_1`

  it('offers to try a page again', () => {
    assert.deepEqual(failureOf({ fromUrl, method: 'get', returnHref: null }), { kind: 'page' })
  })

  it('sends a write back to the page it came from', () => {
    assert.deepEqual(failureOf({ fromUrl, method: 'post', returnHref: null }), {
      href: fromUrl,
      kind: 'write',
    })
  })

  it('offers no page for a write that names none where none is known', () => {
    assert.deepEqual(failureOf({ fromUrl: null, method: 'post', returnHref: null }), {
      href: null,
      kind: 'write',
    })
  })

  it("sends a dialog's write to where its Zrušit leads", () => {
    assert.deepEqual(failureOf({ fromUrl, method: 'post', returnHref: '/proofreading' }), {
      href: '/proofreading',
      kind: 'write',
    })
  })
})
