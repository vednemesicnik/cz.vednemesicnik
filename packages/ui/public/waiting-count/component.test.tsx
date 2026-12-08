import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { WaitingCount } from './component.tsx'

describe('WaitingCount', () => {
  it('draws what waits in the attention ink, its attributes passed through', async () => {
    let html = await renderToString(<WaitingCount role="cell">3</WaitingCount>)
    assert.match(html, /<span role="cell" class="rmxc-[^"]+">3<\/span>/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*color: var\(--state-attention-text\)/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*font-variant-numeric: tabular-nums/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })
})
