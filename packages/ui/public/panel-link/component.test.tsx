import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { PanelLink } from './component.tsx'

describe('PanelLink', () => {
  it('opens its page in a new tab, marked for the eye and for a screen reader', async () => {
    let html = await renderToString(<PanelLink href="/manual">Manuál</PanelLink>)
    let link = /<a [^>]*>/.exec(html)?.[0] ?? ''
    assert.match(link, /class="rmxc-[^" ]+"/)
    assert.doesNotMatch(html, /class="[^"]*vdm-(?!sr-only)/)
    assert.match(link, /href="\/manual"/)
    assert.match(link, /target="_blank"/)
    assert.match(link, /rel="noopener"/)
    assert.match(link, /data-panel-row/)
    assert.match(html, /Manuál/)
    assert.match(html, /<span class="vdm-sr-only">/)
  })

  it('takes a 44 px row in the menu and closes up to a row above it', async () => {
    let html = await renderToString(<PanelLink href="/manual">Manuál</PanelLink>)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*\[data-panel\]\[data-menu\] & \{/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*\[data-panel-row\] \+ & \{/)
  })
})
