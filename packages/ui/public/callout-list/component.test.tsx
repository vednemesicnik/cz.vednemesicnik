import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { CalloutList } from './component.tsx'

describe('CalloutList', () => {
  it('draws a callout’s list with its own style and keeps its items bare', async () => {
    let html = await renderToString(
      <CalloutList>
        <li>
          <a href="#name">Název článku</a>
        </li>
      </CalloutList>,
    )
    assert.match(
      html,
      /<ul data-callout-list="" class="rmxc-[^" ]+"><li><a href="#name">Název článku<\/a><\/li><\/ul>$/,
    )
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*padding-left: 18px/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*& a[^<]*color: inherit/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*\[data-callout-group\] \+ &/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('passes the attributes of a `<ul>` through', async () => {
    let html = await renderToString(<CalloutList aria-label="Chyby" />)
    assert.match(html, /<ul aria-label="Chyby" data-callout-list=""/)
  })
})
