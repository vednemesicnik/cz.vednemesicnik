import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { PhoneRowTitle } from './component.tsx'

describe('PhoneRowTitle', () => {
  it('is a link where the row has something to open, and plain text where not', async () => {
    let linked = await renderToString(<PhoneRowTitle href="/parcels/7">Balík 7</PhoneRowTitle>)
    let plain = await renderToString(<PhoneRowTitle>Balík 7</PhoneRowTitle>)

    assert.match(linked, /<a [^>]*href="\/parcels\/7"[^>]*>/)
    assert.doesNotMatch(plain, /<a /)
    assert.match(plain, /Balík 7/)
  })
})
