import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { BlockFoot } from './component.tsx'

describe('BlockFoot', () => {
  it('draws a quiet sentence after a hairline, with no margin of its own', async () => {
    let html = await renderToString(<BlockFoot>Ukazuje se 50 posledních.</BlockFoot>)
    assert.match(
      html,
      /<div data-block-foot="" class="rmxc-[^"]+">Ukazuje se 50 posledních\.<\/div>/,
    )
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*border-top: 1px solid var\(--border\)/)
    assert.doesNotMatch(html, /<style data-rmx-style[^>]*>[^<]*margin/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })
})
