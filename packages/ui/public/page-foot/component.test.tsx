import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { PageFoot } from './component.tsx'

describe('PageFoot', () => {
  it('opens the manual in a new tab, marked for the eye and for a screen reader', async () => {
    let html = await renderToString(<PageFoot href="/manual#pozvani" />)
    let link = /<a [^>]*>/.exec(html)?.[0] ?? ''
    assert.match(html, /<\/head><footer data-page-foot="" class="rmxc-[^" ]+">/)
    assert.doesNotMatch(html, /class="[^"]*vdm-(?!sr-only)/)
    assert.match(link, /href="\/manual#pozvani"/)
    assert.match(link, /target="_blank"/)
    assert.match(link, /rel="noopener"/)
    assert.match(html, />Manuál</)
    assert.match(html, /<span class="vdm-sr-only">/)
  })

  it('stands last on the window’s bottom edge, a 44 px target, never pinned', async () => {
    let html = await renderToString(<PageFoot href="/manual" />)
    assert.match(html, /margin-top: auto/)
    assert.match(html, /min-height: 44px/)
    assert.doesNotMatch(html, /position: (sticky|fixed)/)
    assert.match(html, /@media \(max-width: 767\.98px\)/)
  })
})
