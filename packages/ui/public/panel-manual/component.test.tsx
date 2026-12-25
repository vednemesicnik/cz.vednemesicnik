import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { PanelManual } from './component.tsx'

describe('PanelManual', () => {
  it('opens the manual in a new tab, marked for the eye and for a screen reader', async () => {
    let html = await renderToString(<PanelManual />)
    let link = /<a [^>]*>/.exec(html)?.[0] ?? ''
    assert.match(link, /class="rmxc-[^" ]+"/)
    assert.doesNotMatch(html, /class="[^"]*vdm-(?!sr-only)/)
    assert.match(link, /href="\/manual"/)
    assert.match(link, /target="_blank"/)
    assert.match(link, /rel="noopener"/)
    assert.match(link, /data-panel-manual/)
    assert.doesNotMatch(link, /aria-current/)
    assert.match(html, />Manuál</)
    assert.match(html, /<span class="vdm-sr-only">/)
  })

  it('takes a 44 px row in the menu', async () => {
    let html = await renderToString(<PanelManual />)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*\[data-panel\]\[data-menu\] & \{/)
    assert.match(html, /min-height: 44px/)
  })

  it('draws the focus ring over the rows beside it', async () => {
    let html = await renderToString(<PanelManual />)
    assert.match(html, /&:focus-visible \{[^}]*box-shadow: var\(--focus-shadow\)[^}]*z-index: 1/)
  })
})
