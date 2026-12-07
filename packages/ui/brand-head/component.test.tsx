import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { BrandHead } from './component.tsx'

describe('BrandHead', () => {
  it('draws the mark, the magazine’s name and the app’s in a header', async () => {
    let html = await renderToString(<BrandHead appName="Účty" />)
    assert.match(
      html,
      /<header data-brand-head="" class="rmxc-[^" ]+"><svg aria-hidden="true" height="30"/,
    )
    assert.match(html, /<span class="vdm-sr-only">Vedneměsíčník<\/span>/)
    assert.match(html, /<span data-mirror="" class="rmxc-[^" ]+">m<\/span>/)
    assert.match(html, /<span class="rmxc-[^" ]+">Účty<\/span><\/span><\/header>/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*padding: 20px 32px 14px/)
    assert.match(html, /@media \(max-width: 767\.98px\)[^<]*padding: 16px 20px 12px/)
    assert.doesNotMatch(html, /class="vdm-(?!sr-only)/)
  })
})
