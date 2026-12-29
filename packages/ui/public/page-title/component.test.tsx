import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { PageTitle } from './component.tsx'

describe('PageTitle', () => {
  it('draws the page’s h1 with its own style, not the stylesheet', async () => {
    let html = await renderToString(<PageTitle id="title">Nastavení</PageTitle>)
    assert.match(html, /<h1 id="title" class="rmxc-[^"]+">Nastavení<\/h1>/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*font-size: var\(--page-title-font-size\)/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('places itself in a list header and in a detail header', async () => {
    let html = await renderToString(<PageTitle>Vydání</PageTitle>)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*\[data-list-header\] > &/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*\[data-detail-header-about\] > &/)
  })

  it('takes focus where the page asks for it', async () => {
    let html = await renderToString(<PageTitle isFocused>VDM_2026_5</PageTitle>)
    assert.match(html, /<h1 autofocus tabindex="-1" class="rmxc-[^"]+">VDM_2026_5<\/h1>/i)
  })
})
