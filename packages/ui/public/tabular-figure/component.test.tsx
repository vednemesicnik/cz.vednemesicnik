import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { TabularFigure } from './component.tsx'

describe('TabularFigure', () => {
  it('draws a number in digits of one width, its attributes passed through', async () => {
    let html = await renderToString(<TabularFigure role="cell">12</TabularFigure>)
    assert.match(html, /<span role="cell" class="rmxc-[^"]+">12<\/span>/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*font-variant-numeric: tabular-nums/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })
})
