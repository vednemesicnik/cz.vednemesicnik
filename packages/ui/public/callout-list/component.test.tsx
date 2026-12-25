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

  it('closes the focus ring on each line of a link that wraps', async () => {
    let html = await renderToString(<CalloutList />)
    assert.match(html, /[^-]box-decoration-break: clone[^}]*-webkit-box-decoration-break: clone/)
    let focused = /& a:focus-visible \{([^}]*)\}/.exec(html)?.[1] ?? ''
    assert.match(focused, /box-shadow: var\(--focus-shadow\)/)
    assert.doesNotMatch(
      focused,
      /box-decoration-break/,
      'set on focus, it moves the text in Safari',
    )
  })
})
