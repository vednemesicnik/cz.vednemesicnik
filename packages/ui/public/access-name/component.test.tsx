import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { AccessName } from './component.tsx'

describe('AccessName', () => {
  it('leads where the row does, and is plain text without an address', async () => {
    let linked = await renderToString(<AccessName href="/boards/spolek">Spolek</AccessName>)
    assert.match(linked, /<a [^>]*href="\/boards\/spolek"[^>]*>Spolek<\/a>/)

    let plain = await renderToString(<AccessName>Spolek</AccessName>)
    assert.doesNotMatch(plain, /<a /)
  })
})
