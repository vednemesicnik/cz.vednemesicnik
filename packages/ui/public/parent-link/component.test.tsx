import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { ParentLink } from './component.tsx'

describe('ParentLink', () => {
  it('draws the way up with the `‹` outside the underlined name', async () => {
    let html = await renderToString(<ParentLink href="/nastaveni">Nastavení</ParentLink>)
    assert.match(
      html,
      /<a href="\/nastaveni" data-parent-link="" class="rmxc-[^"]+"><span aria-hidden="true">‹<\/span><span>Nastavení<\/span><\/a>$/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('draws its look with its own style, the underline under the name only', async () => {
    let html = await renderToString(<ParentLink href="/nastaveni">Nastavení</ParentLink>)
    assert.match(
      html,
      /<style data-rmx-style[^>]*>[^<]*& > :last-child \{\s*text-decoration: underline/,
    )
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*min-height: 44px/)
  })
})
