import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Wordmark } from './component.tsx'

describe('Wordmark', () => {
  it('mirrors the letters of měsíčník and reads the name once', async () => {
    let html = await renderToString(<Wordmark />)
    assert.match(html, /<span class="vdm-sr-only">Vedneměsíčník<\/span>/)
    assert.equal(html.match(/<span data-mirror=""/g)?.length, 8)
    assert.doesNotMatch(html, /class="[^"]*vdm-(?!sr-only)/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*\[data-mirror\]/)
  })

  it('draws the size and weight the caller gives', async () => {
    let html = await renderToString(<Wordmark as="p" size={28} weight={700} />)
    assert.match(html, /<p style="font-size: 28px; font-weight: 700;" class="rmxc-[^"]+">/)
  })
})
